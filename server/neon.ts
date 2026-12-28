import { neon } from "@neondatabase/serverless";

// Only the server connects to this schema. Concurrent cold starts serialize
// first-time setup in one transaction.
export const setup = [
  "SELECT pg_advisory_xact_lock(728391206)",
  "CREATE SCHEMA IF NOT EXISTS wavelength",
  "REVOKE ALL ON SCHEMA wavelength FROM PUBLIC",
  `CREATE TABLE IF NOT EXISTS wavelength.users (
    id text PRIMARY KEY, email text NOT NULL UNIQUE, name text NOT NULL,
    password_hash text NOT NULL, token_version integer NOT NULL DEFAULT 0,
    channel_name text, handle text, bio text, avatar_url text, avatar_color text,
    niche text, target_audience text, tone text, youtube_channel_id text,
    upload_goal text, creator_brief text, social_links text,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS wavelength.workspaces (
    user_id text PRIMARY KEY REFERENCES wavelength.users(id) ON DELETE CASCADE,
    value jsonb NOT NULL, version integer NOT NULL DEFAULT 1,
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS wavelength.ai_usage (
    user_id text NOT NULL REFERENCES wavelength.users(id) ON DELETE CASCADE,
    day text NOT NULL,
    text_requests integer NOT NULL DEFAULT 0,
    image_requests integer NOT NULL DEFAULT 0,
    tokens_used integer NOT NULL DEFAULT 0,
    deduped_requests integer NOT NULL DEFAULT 0,
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, day)
  )`,
];

export function connectNeon(url: string) {
  const sql = neon(url);
  let ready: Promise<unknown> | undefined;
  async function initialize() {
    const [row] = await sql.query("SELECT to_regclass('wavelength.ai_usage') AS existing");
    if (!row.existing) await sql.transaction(setup.map(statement => sql.query(statement)));
  }
  return async function query(statement: string, values: unknown[] = []) {
    try {
      ready ??= initialize().catch(error => { ready = undefined; throw error; });
      await ready;
      return await sql.query(statement, values);
    } catch {
      throw Object.assign(new Error("Cloud database unavailable."), { status: 503 });
    }
  };
}
