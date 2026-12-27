import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { createRequire } from "node:module";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { config } from "./config.js";
import { isHexColor, isSafeHttpUrl } from "./security.js";

const require = createRequire(import.meta.url);

// Lazy SQLite loader — node:sqlite is only available in Node.js >= 22.5.
// Serverless environments (Vercel Node 20) must configure Supabase.
type SqliteDb = {
  exec(sql: string): void;
  prepare(sql: string): {
    run(...params: unknown[]): unknown;
    get(...params: unknown[]): unknown;
  };
};

let DatabaseSyncCtor: (new (path: string) => SqliteDb) | null = null;
function getSqliteClass(): new (path: string) => SqliteDb {
  if (!DatabaseSyncCtor) {
    try {
      DatabaseSyncCtor = (require("node:sqlite") as { DatabaseSync: new (path: string) => SqliteDb })
        .DatabaseSync;
    } catch {
      throw new Error(
        "node:sqlite is not available in this Node.js version. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY for cloud persistence."
      );
    }
  }
  return DatabaseSyncCtor;
}

export interface User {
  id: string;
  email: string;
  name: string;
  channel_name?: string;
  handle?: string;
  bio?: string;
  avatar_url?: string;
  avatar_color?: string;
  niche?: string;
  target_audience?: string;
  tone?: string;
  youtube_channel_id?: string;
  upload_goal?: string;
  creator_brief?: string;
  social_links?: string;
  token_version?: number;
  created_at?: string;
}

export interface UserRow extends User {
  password_hash: string;
  token_version: number;
  created_at: string;
}

export interface VersionedState {
  state: Record<string, unknown>;
  version: number;
}

export class StateConflictError extends Error {
  currentVersion: number;
  constructor(currentVersion: number) {
    super("Your workspace was updated in another tab. Refresh to get the latest changes.");
    this.name = "StateConflictError";
    this.currentVersion = currentVersion;
  }
}

const APP_KEY = "app";

let supabase: SupabaseClient | null = null;
if (config.supabaseUrl && config.supabaseServiceRoleKey) {
  supabase = createClient(config.supabaseUrl, config.supabaseServiceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
} else if (process.env.VERCEL) {
  console.warn(
    "WARNING: SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing on Vercel. Persistent storage is unavailable."
  );
}

let sqliteDb: SqliteDb | null = null;

function getSqliteDb(): SqliteDb {
  if (!sqliteDb) {
    if (process.env.VERCEL) throw new Error("Persistent storage is unavailable.");
    const dbPath = config.dbPath;
    try {
      mkdirSync(dirname(dbPath), { recursive: true });
    } catch {
      // Directory already exists
    }
    const DB = getSqliteClass();
    sqliteDb = new DB(dbPath);

    sqliteDb.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      PRAGMA busy_timeout = 5000;

      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        token_version INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS kv (
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        key TEXT NOT NULL,
        value TEXT NOT NULL,
        version INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (user_id, key)
      );
    `);

    const migrations = [
      "ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 0;",
      "ALTER TABLE users ADD COLUMN channel_name TEXT;",
      "ALTER TABLE users ADD COLUMN handle TEXT;",
      "ALTER TABLE users ADD COLUMN bio TEXT;",
      "ALTER TABLE users ADD COLUMN avatar_url TEXT;",
      "ALTER TABLE users ADD COLUMN avatar_color TEXT;",
      "ALTER TABLE users ADD COLUMN niche TEXT;",
      "ALTER TABLE users ADD COLUMN target_audience TEXT;",
      "ALTER TABLE users ADD COLUMN tone TEXT;",
      "ALTER TABLE users ADD COLUMN youtube_channel_id TEXT;",
      "ALTER TABLE users ADD COLUMN upload_goal TEXT;",
      "ALTER TABLE users ADD COLUMN creator_brief TEXT;",
      "ALTER TABLE users ADD COLUMN social_links TEXT;",
      "ALTER TABLE kv ADD COLUMN version INTEGER NOT NULL DEFAULT 0;",
    ];

    for (const sql of migrations) {
      try {
        sqliteDb.exec(sql);
      } catch {
        // Column already exists
      }
    }
  }
  return sqliteDb;
}

const MAX_SOCIAL_LINKS_LENGTH = 2048;

function sanitizeSocialLinks(input: unknown): string {
  let obj: Record<string, unknown> = {};
  if (typeof input === "string") {
    if (input.length > MAX_SOCIAL_LINKS_LENGTH) {
      throw new Error("Social links payload is too large.");
    }
    try {
      const parsed = JSON.parse(input);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        obj = parsed as Record<string, unknown>;
      }
    } catch {
      return "{}";
    }
  } else if (input && typeof input === "object" && !Array.isArray(input)) {
    obj = input as Record<string, unknown>;
  }

  const allowedKeys = ["twitter", "github", "discord", "website", "linkedin", "youtube"] as const;
  const clean: Record<string, string> = {};
  for (const key of allowedKeys) {
    const raw = obj[key];
    if (typeof raw !== "string") continue;
    const trimmed = raw.trim().slice(0, 300);
    if (!trimmed) continue;
    // Discord allows handles/invites without URL scheme; URL fields require http(s)
    if (key === "discord") {
      clean[key] = trimmed;
    } else if (isSafeHttpUrl(trimmed)) {
      clean[key] = trimmed;
    }
  }
  return JSON.stringify(clean);
}

type ProfilePatch = Partial<Omit<User, "id" | "email" | "created_at" | "token_version">>;

function normalizeProfilePatch(data: ProfilePatch): Record<string, string> {
  const normalized: Record<string, string> = {};
  const textField = (key: keyof ProfilePatch, max: number) => {
    const v = data[key];
    if (v !== undefined) {
      normalized[key] = String(v).trim().slice(0, max);
    }
  };

  textField("name", 60);
  textField("channel_name", 100);
  textField("handle", 60);
  textField("bio", 500);
  textField("niche", 200);
  textField("target_audience", 200);
  textField("tone", 100);
  textField("youtube_channel_id", 100);
  textField("upload_goal", 100);
  textField("creator_brief", 500);

  if (data.avatar_url !== undefined) {
    const trimmed = String(data.avatar_url).trim().slice(0, 500);
    normalized.avatar_url = !trimmed || isSafeHttpUrl(trimmed) ? trimmed : "";
  }
  if (data.avatar_color !== undefined) {
    const trimmed = String(data.avatar_color).trim();
    normalized.avatar_color = isHexColor(trimmed) ? trimmed : "#FF6B4A";
  }
  if (data.social_links !== undefined) {
    normalized.social_links = sanitizeSocialLinks(data.social_links);
  }
  return normalized;
}

export async function createUser(input: {
  id: string;
  email: string;
  name: string;
  password_hash: string;
}): Promise<void> {
  if (supabase) {
    const { error } = await supabase.from("users").insert({
      id: input.id,
      email: input.email,
      name: input.name,
      password_hash: input.password_hash,
      token_version: 0,
    });
    if (error) {
      if (error.code === "23505") {
        const dup = new Error("DUPLICATE_EMAIL");
        dup.name = "DuplicateEmailError";
        throw dup;
      }
      throw new Error(`Database error creating user: ${error.message}`);
    }
    return;
  }

  try {
    getSqliteDb()
      .prepare("INSERT INTO users (id, email, name, password_hash, token_version) VALUES (?, ?, ?, ?, 0)")
      .run(input.id, input.email, input.name, input.password_hash);
  } catch (err) {
    if (err instanceof Error && err.message.includes("UNIQUE constraint failed")) {
      const dup = new Error("DUPLICATE_EMAIL");
      dup.name = "DuplicateEmailError";
      throw dup;
    }
    throw err;
  }
}

export async function findUserByEmail(email: string): Promise<UserRow | undefined> {
  if (supabase) {
    const { data, error } = await supabase
      .from("users")
      .select("*")
      .eq("email", email)
      .maybeSingle();
    if (error) {
      throw new Error(`Database error looking up user: ${error.message}`);
    }
    return (data as UserRow) || undefined;
  }

  return getSqliteDb().prepare("SELECT * FROM users WHERE email = ?").get(email) as
    | UserRow
    | undefined;
}

export async function findUserById(id: string): Promise<UserRow | undefined> {
  if (supabase) {
    const { data, error } = await supabase
      .from("users")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (error) {
      throw new Error(`Database error loading user: ${error.message}`);
    }
    return (data as UserRow) || undefined;
  }

  return getSqliteDb().prepare("SELECT * FROM users WHERE id = ?").get(id) as
    | UserRow
    | undefined;
}

export async function updateUserProfile(
  id: string,
  data: ProfilePatch
): Promise<UserRow | undefined> {
  const patch = normalizeProfilePatch(data);
  const keys = Object.keys(patch);

  if (supabase) {
    if (keys.length > 0) {
      const { error } = await supabase.from("users").update(patch).eq("id", id);
      if (error) {
        throw new Error(`Database error updating profile: ${error.message}`);
      }
    }
    return findUserById(id);
  }

  const user = await findUserById(id);
  if (!user) return undefined;

  if (keys.length > 0) {
    const assignments = keys.map((k) => `${k} = ?`).join(", ");
    const values = keys.map((k) => patch[k]);
    getSqliteDb()
      .prepare(`UPDATE users SET ${assignments} WHERE id = ?`)
      .run(...values, id);
  }

  return findUserById(id);
}

export async function updateUserPassword(
  id: string,
  password_hash: string
): Promise<number> {
  const existing = await findUserById(id);
  if (!existing) throw new Error("User not found.");
  const nextTokenVersion = (existing.token_version ?? 0) + 1;

  if (supabase) {
    const { error } = await supabase
      .from("users")
      .update({ password_hash, token_version: nextTokenVersion })
      .eq("id", id);
    if (error) throw new Error(`Database error updating password: ${error.message}`);
    return nextTokenVersion;
  }

  getSqliteDb()
    .prepare("UPDATE users SET password_hash = ?, token_version = ? WHERE id = ?")
    .run(password_hash, nextTokenVersion, id);
  return nextTokenVersion;
}

export async function getState(userId: string): Promise<VersionedState> {
  if (supabase) {
    const { data, error } = await supabase
      .from("kv")
      .select("value, version")
      .eq("user_id", userId)
      .eq("key", APP_KEY)
      .maybeSingle();
    if (error) {
      throw new Error(`Database error loading state: ${error.message}`);
    }
    if (!data) return { state: {}, version: 0 };
    try {
      return {
        state: JSON.parse(data.value) as Record<string, unknown>,
        version: typeof data.version === "number" ? data.version : 0,
      };
    } catch {
      return { state: {}, version: typeof data.version === "number" ? data.version : 0 };
    }
  }

  const row = getSqliteDb()
    .prepare("SELECT value, version FROM kv WHERE user_id = ? AND key = ?")
    .get(userId, APP_KEY) as { value: string; version?: number } | undefined;
  if (!row) return { state: {}, version: 0 };
  try {
    return {
      state: JSON.parse(row.value) as Record<string, unknown>,
      version: typeof row.version === "number" ? row.version : 0,
    };
  } catch {
    return { state: {}, version: typeof row.version === "number" ? row.version : 0 };
  }
}

export async function setState(
  userId: string,
  value: string,
  expectedVersion?: number
): Promise<number> {
  if (supabase) {
    // Atomic optimistic concurrency control (no read-then-upsert race condition).
    if (expectedVersion === undefined) {
      const current = await getState(userId);
      const nextVersion = current.version + 1;
      const { error } = await supabase.from("kv").upsert(
        {
          user_id: userId,
          key: APP_KEY,
          value,
          version: nextVersion,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id,key" }
      );
      if (error) throw new Error(`Database error saving state: ${error.message}`);
      return nextVersion;
    }

    if (expectedVersion === 0) {
      const { error } = await supabase.from("kv").insert({
        user_id: userId,
        key: APP_KEY,
        value,
        version: 1,
        updated_at: new Date().toISOString(),
      });
      if (!error) return 1;
      if (error.code === "23505") {
        const current = await getState(userId);
        throw new StateConflictError(current.version);
      }
      throw new Error(`Database error inserting state: ${error.message}`);
    }

    const nextVersion = expectedVersion + 1;
    const { data, error } = await supabase
      .from("kv")
      .update({
        value,
        version: nextVersion,
        updated_at: new Date().toISOString(),
      })
      .eq("user_id", userId)
      .eq("key", APP_KEY)
      .eq("version", expectedVersion)
      .select("version");
    if (error) throw new Error(`Database error saving state: ${error.message}`);
    if (!data || data.length === 0) {
      const current = await getState(userId);
      throw new StateConflictError(current.version);
    }
    return nextVersion;
  }

  const db = getSqliteDb();
  const row = db
    .prepare("SELECT version FROM kv WHERE user_id = ? AND key = ?")
    .get(userId, APP_KEY) as { version?: number } | undefined;
  const currentVersion = typeof row?.version === "number" ? row.version : 0;

  if (expectedVersion !== undefined && currentVersion !== expectedVersion) {
    throw new StateConflictError(currentVersion);
  }
  const nextVersion = currentVersion + 1;
  db.prepare(
    `INSERT INTO kv (user_id, key, value, version, updated_at) VALUES (?, ?, ?, ?, datetime('now'))
     ON CONFLICT(user_id, key) DO UPDATE SET
       value = excluded.value,
       version = excluded.version,
       updated_at = datetime('now')`
  ).run(userId, APP_KEY, value, nextVersion);
  return nextVersion;
}
