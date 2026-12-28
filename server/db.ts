import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { createRequire } from "node:module";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { config } from "./config.js";
import { connectNeon } from "./neon.js";
import { isHexColor, isSafeHttpUrl } from "./security.js";

const require = createRequire(import.meta.url);

// Lazy SQLite loader — node:sqlite is only available in Node.js >= 22.5.
// Vercel requires persistent cloud storage.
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

const pg = config.neonUrl ? connectNeon(config.neonUrl) : null;
let supabase: SupabaseClient | null = null;
if (!pg && config.supabaseUrl && config.supabaseServiceRoleKey) {
  supabase = createClient(config.supabaseUrl, config.supabaseServiceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
} else if (!pg && process.env.VERCEL) {
  console.warn("No persistent database configured. Set DATABASE_URL.");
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

      CREATE TABLE IF NOT EXISTS ai_usage (
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        day TEXT NOT NULL,
        text_requests INTEGER NOT NULL DEFAULT 0,
        image_requests INTEGER NOT NULL DEFAULT 0,
        tokens_used INTEGER NOT NULL DEFAULT 0,
        deduped_requests INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (user_id, day)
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
  if (pg) {
    const rows = await pg(
      "INSERT INTO wavelength.users(id,email,name,password_hash) VALUES ($1,$2,$3,$4) ON CONFLICT (email) DO NOTHING RETURNING id",
      [input.id, input.email, input.name, input.password_hash]
    );
    if (!rows.length) throw Object.assign(new Error("DUPLICATE_EMAIL"), { name: "DuplicateEmailError" });
    return;
  }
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
  if (pg) return (await pg("SELECT * FROM wavelength.users WHERE email=$1", [email]))[0] as UserRow | undefined;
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
  if (pg) return (await pg("SELECT * FROM wavelength.users WHERE id=$1", [id]))[0] as UserRow | undefined;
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
  if (pg && keys.length) {
    // Only column names allowlisted by normalizeProfilePatch reach this point.
    const fields = keys.map((key, i) => `${key}=$${i + 2}`).join(", ");
    return (await pg(`UPDATE wavelength.users SET ${fields} WHERE id=$1 RETURNING *`,
      [id, ...keys.map(key => patch[key])]))[0] as UserRow | undefined;
  }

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
  if (pg) {
    const [row] = await pg("UPDATE wavelength.users SET password_hash=$2, token_version=token_version+1 WHERE id=$1 RETURNING token_version", [id, password_hash]);
    if (!row) throw new Error("User not found.");
    return row.token_version;
  }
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
  if (pg) {
    const [row] = await pg("SELECT value, version FROM wavelength.workspaces WHERE user_id=$1", [userId]);
    return row ? { state: row.value, version: row.version } : { state: {}, version: 0 };
  }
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
  if (pg) {
    const [saved] = expectedVersion !== undefined && expectedVersion > 0
      ? await pg(`UPDATE wavelength.workspaces SET value=$2::jsonb, version=version+1, updated_at=now()
          WHERE user_id=$1 AND version=$3 RETURNING version`, [userId, value, expectedVersion])
      : await pg(`INSERT INTO wavelength.workspaces AS w(user_id,value) VALUES ($1,$2::jsonb)
          ON CONFLICT (user_id) DO UPDATE SET value=excluded.value, version=w.version+1, updated_at=now()
          WHERE $3::boolean RETURNING version`, [userId, value, expectedVersion === undefined]);
    if (!saved) throw new StateConflictError((await getState(userId)).version);
    return saved.version;
  }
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

/** Deletes a user and cascades to their workspace records across Neon, Supabase, and SQLite. */
export async function deleteUser(id: string): Promise<boolean> {
  if (pg) {
    const rows = await pg("DELETE FROM wavelength.users WHERE id=$1 RETURNING id", [id]);
    return Array.isArray(rows) && rows.length > 0;
  }
  if (supabase) {
    const { data, error } = await supabase.from("users").delete().eq("id", id).select("id");
    if (error) throw new Error(`Database error deleting user: ${error.message}`);
    return Boolean(data && data.length > 0);
  }
  const db = getSqliteDb();
  const res = db.prepare("DELETE FROM users WHERE id = ?").run(id) as { changes?: number };
  return (res?.changes ?? 0) > 0;
}

export interface AIUsageRow {
  day: string;
  textRequests: number;
  imageRequests: number;
  tokensUsed: number;
  dedupedRequests: number;
}

function emptyUsageRow(day: string): AIUsageRow {
  return { day, textRequests: 0, imageRequests: 0, tokensUsed: 0, dedupedRequests: 0 };
}

function mapUsageRow(row: Record<string, unknown> | undefined, day: string): AIUsageRow {
  if (!row) return emptyUsageRow(day);
  return {
    day: String(row.day ?? day),
    textRequests: Number(row.text_requests ?? 0),
    imageRequests: Number(row.image_requests ?? 0),
    tokensUsed: Number(row.tokens_used ?? 0),
    dedupedRequests: Number(row.deduped_requests ?? 0),
  };
}

export async function getAIUsageRow(userId: string, day: string): Promise<AIUsageRow | null> {
  if (pg) {
    const [row] = await pg(
      "SELECT day, text_requests, image_requests, tokens_used, deduped_requests FROM wavelength.ai_usage WHERE user_id=$1 AND day=$2",
      [userId, day]
    );
    return mapUsageRow(row as Record<string, unknown> | undefined, day);
  }
  if (supabase) return null; // Supabase deployments fall back to in-memory unless ai_usage table is migrated.
  const db = getSqliteDb();
  const row = db
    .prepare(
      "SELECT day, text_requests, image_requests, tokens_used, deduped_requests FROM ai_usage WHERE user_id = ? AND day = ?"
    )
    .get(userId, day) as Record<string, unknown> | undefined;
  return mapUsageRow(row, day);
}

/**
 * Atomically checks and increments a user's daily AI request quota in Neon Postgres or SQLite.
 * Returns null when running on Supabase (caller falls back to in-memory counters).
 */
export async function incrementAIUsageRequest(
  userId: string,
  day: string,
  kind: "text" | "image",
  limits: { textLimit: number; imageLimit: number; tokenLimit: number }
): Promise<{ allowed: boolean; row: AIUsageRow; exceeded?: "text" | "image" | "token" } | null> {
  if (pg) {
    await pg(
      "INSERT INTO wavelength.ai_usage (user_id, day) VALUES ($1, $2) ON CONFLICT (user_id, day) DO NOTHING",
      [userId, day]
    );
    const col = kind === "image" ? "image_requests" : "text_requests";
    const limit = kind === "image" ? limits.imageLimit : limits.textLimit;
    const [updated] = await pg(
      `UPDATE wavelength.ai_usage
       SET ${col} = ${col} + 1, updated_at = now()
       WHERE user_id = $1 AND day = $2
         AND ($3 = 0 OR ${col} < $3)
         AND ($4 = 0 OR tokens_used < $4)
       RETURNING day, text_requests, image_requests, tokens_used, deduped_requests`,
      [userId, day, limit, limits.tokenLimit]
    );
    if (updated) {
      return { allowed: true, row: mapUsageRow(updated as Record<string, unknown>, day) };
    }
    const current = (await getAIUsageRow(userId, day)) || emptyUsageRow(day);
    const exceeded =
      limits.tokenLimit > 0 && current.tokensUsed >= limits.tokenLimit
        ? "token"
        : kind;
    return { allowed: false, row: current, exceeded };
  }

  if (supabase) return null;

  const db = getSqliteDb();
  db.prepare("INSERT INTO ai_usage (user_id, day) VALUES (?, ?) ON CONFLICT(user_id, day) DO NOTHING").run(
    userId,
    day
  );
  const col = kind === "image" ? "image_requests" : "text_requests";
  const limit = kind === "image" ? limits.imageLimit : limits.textLimit;
  const res = db
    .prepare(
      `UPDATE ai_usage
       SET ${col} = ${col} + 1, updated_at = datetime('now')
       WHERE user_id = ? AND day = ?
         AND (? = 0 OR ${col} < ?)
         AND (? = 0 OR tokens_used < ?)`
    )
    .run(userId, day, limit, limit, limits.tokenLimit, limits.tokenLimit) as { changes?: number };
  const current = (await getAIUsageRow(userId, day)) || emptyUsageRow(day);
  if ((res?.changes ?? 0) > 0) {
    return { allowed: true, row: current };
  }
  const exceeded =
    limits.tokenLimit > 0 && current.tokensUsed >= limits.tokenLimit
      ? "token"
      : kind;
  return { allowed: false, row: current, exceeded };
}

export async function addAIUsageTokens(userId: string, day: string, tokens: number): Promise<void> {
  if (!Number.isFinite(tokens) || tokens <= 0) return;
  const amount = Math.floor(tokens);
  if (pg) {
    await pg(
      `INSERT INTO wavelength.ai_usage (user_id, day, tokens_used)
       VALUES ($1, $2, $3)
       ON CONFLICT (user_id, day) DO UPDATE
       SET tokens_used = wavelength.ai_usage.tokens_used + EXCLUDED.tokens_used,
           updated_at = now()`,
      [userId, day, amount]
    );
    return;
  }
  if (supabase) return;
  const db = getSqliteDb();
  db.prepare(
    `INSERT INTO ai_usage (user_id, day, tokens_used)
     VALUES (?, ?, ?)
     ON CONFLICT(user_id, day) DO UPDATE
     SET tokens_used = ai_usage.tokens_used + excluded.tokens_used,
         updated_at = datetime('now')`
  ).run(userId, day, amount);
}

export async function addAIUsageDeduped(userId: string, day: string): Promise<void> {
  if (pg) {
    await pg(
      `INSERT INTO wavelength.ai_usage (user_id, day, deduped_requests)
       VALUES ($1, $2, 1)
       ON CONFLICT (user_id, day) DO UPDATE
       SET deduped_requests = wavelength.ai_usage.deduped_requests + 1,
           updated_at = now()`,
      [userId, day]
    );
    return;
  }
  if (supabase) return;
  const db = getSqliteDb();
  db.prepare(
    `INSERT INTO ai_usage (user_id, day, deduped_requests)
     VALUES (?, ?, 1)
     ON CONFLICT(user_id, day) DO UPDATE
     SET deduped_requests = ai_usage.deduped_requests + 1,
         updated_at = datetime('now')`
  ).run(userId, day);
}
