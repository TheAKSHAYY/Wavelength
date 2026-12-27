-- Wavelength Supabase Schema (Hardened — Reference Schema)
-- Review supabase/MIGRATION_PLAN.md before running against any live database.
-- Idempotent for fresh deployments; additive migrations live in supabase/migrations/.

-- 1. Users table (email UNIQUE already creates a unique B-tree index)
CREATE TABLE IF NOT EXISTS public.users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  token_version INTEGER NOT NULL DEFAULT 0,
  channel_name TEXT,
  handle TEXT,
  bio TEXT,
  avatar_url TEXT,
  avatar_color TEXT DEFAULT '#FF6B4A',
  niche TEXT,
  target_audience TEXT,
  tone TEXT,
  youtube_channel_id TEXT,
  upload_goal TEXT,
  creator_brief TEXT,
  social_links TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 2. Key-Value (App State) table with optimistic concurrency version
-- PRIMARY KEY (user_id, key) already indexes user_id as the leading column.
CREATE TABLE IF NOT EXISTS public.kv (
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  value TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  PRIMARY KEY (user_id, key)
);

-- 3. Row Level Security (RLS) lockdown
-- Wavelength accesses Supabase exclusively from the Express backend using
-- SUPABASE_SERVICE_ROLE_KEY. PUBLIC, anon, and authenticated roles have ZERO direct access.
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kv ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow all access to users for backend" ON public.users;
DROP POLICY IF EXISTS "Allow all access to kv for backend" ON public.kv;

REVOKE ALL ON TABLE public.users FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.kv FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.users, public.kv TO service_role;
