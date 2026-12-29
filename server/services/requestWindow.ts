import { createHmac } from "node:crypto";
import type { Store } from "express-rate-limit";
import { config } from "../config.js";
import { connectNeon } from "../neon.js";

// Applied separately by the operator before enabling the store. No automatic DDL.
export const requestWindowDDL = `CREATE TABLE IF NOT EXISTS wavelength.request_windows (
  bucket text PRIMARY KEY, hits integer NOT NULL, expires_at timestamptz NOT NULL
)`;

type Query = (sql: string, args: unknown[]) => Promise<unknown[]>;
export function sharedWindow(scope: string, query: Query, secret: string) {
  const bucket = (key: string) => createHmac("sha256", secret).update(scope + ":" + key).digest("hex");
  return {
    async increment(key: string) {
      const id = bucket(key);
      const [result] = await query(`
        WITH cleanup AS (
          DELETE FROM wavelength.request_windows WHERE bucket IN (
            SELECT bucket FROM wavelength.request_windows
            WHERE expires_at < now() - interval '5 minutes' AND bucket <> $1 LIMIT 32
          ) AND expires_at < now() - interval '5 minutes'
        )
        INSERT INTO wavelength.request_windows AS w (bucket,hits,expires_at)
        VALUES ($1,1,now()+interval '60 seconds')
        ON CONFLICT (bucket) DO UPDATE SET
          hits = CASE WHEN w.expires_at <= now() THEN 1 ELSE w.hits+1 END,
          expires_at = CASE WHEN w.expires_at <= now() THEN excluded.expires_at ELSE w.expires_at END
        RETURNING hits, expires_at`, [id]) as {hits:number; expires_at:string}[];
      return { totalHits: result.hits, resetTime: new Date(result.expires_at) };
    },
    async decrement(key: string) {
      await query("UPDATE wavelength.request_windows SET hits=greatest(hits-1,0) WHERE bucket=$1", [bucket(key)]);
    },
    async resetKey(key: string) {
      await query("DELETE FROM wavelength.request_windows WHERE bucket=$1", [bucket(key)]);
    },
  } satisfies Store;
}

const connection = process.env.WL_SHARED_LIMITS === "1" && config.neonUrl ? connectNeon(config.neonUrl) : null;
export function windowStore(scope: string) {
  return connection ? {store: sharedWindow(scope, connection, config.jwtSecret)} : {};
}
