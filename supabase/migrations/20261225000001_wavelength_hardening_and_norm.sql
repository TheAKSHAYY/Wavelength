-- =============================================================================
-- Migration: 20261225000001_wavelength_hardening_and_norm.sql
-- Status: REVIEWABLE DRAFT — NOT executed against any live database.
-- Safe & non-destructive: preserves all existing rows in public.users and public.kv.
-- =============================================================================

-- 1. Safe additive columns on existing tables
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 0;

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now());

ALTER TABLE public.kv
  ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 0;

-- 2. Remove redundant duplicate indexes (if present from legacy schema)
--    - users.email already has a UNIQUE constraint index
--    - kv PRIMARY KEY (user_id, key) already covers user_id lookups
DROP INDEX IF EXISTS public.idx_users_email;
DROP INDEX IF EXISTS public.idx_kv_user_id;

-- 3. Shared updated_at trigger (SECURITY INVOKER, fixed search_path)
CREATE OR REPLACE FUNCTION public.wavelength_set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := timezone('utc'::text, now());
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.wavelength_set_updated_at() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_users_updated_at ON public.users;
CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION public.wavelength_set_updated_at();

DROP TRIGGER IF EXISTS trg_kv_updated_at ON public.kv;
CREATE TRIGGER trg_kv_updated_at
  BEFORE UPDATE ON public.kv
  FOR EACH ROW
  EXECUTE FUNCTION public.wavelength_set_updated_at();

-- 4. Optional normalized projects table (additive, ready for incremental migration off kv JSON)
CREATE TABLE IF NOT EXISTS public.projects (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 240),
  topic TEXT NOT NULL CHECK (char_length(topic) BETWEEN 1 AND 300),
  content_type TEXT NOT NULL CHECK (content_type IN ('Short', 'Thumbnail', 'Full Video')),
  status TEXT NOT NULL DEFAULT 'Draft'
    CHECK (status IN ('Draft', 'Researching', 'Writing', 'Packaged', 'Ready to Record', 'Published')),
  language TEXT NOT NULL DEFAULT 'English'
    CHECK (language IN ('English', 'Hindi', 'Hinglish')),
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Index FK + common sort path (user's recent projects)
CREATE INDEX IF NOT EXISTS idx_projects_user_updated
  ON public.projects (user_id, updated_at DESC);

DROP TRIGGER IF EXISTS trg_projects_updated_at ON public.projects;
CREATE TRIGGER trg_projects_updated_at
  BEFORE UPDATE ON public.projects
  FOR EACH ROW
  EXECUTE FUNCTION public.wavelength_set_updated_at();

-- 5. Optional channel voice calibration table (future P0 feature: sample scripts for anti-slop tone)
CREATE TABLE IF NOT EXISTS public.channel_voice_profiles (
  user_id TEXT PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  preferred_language TEXT NOT NULL DEFAULT 'English'
    CHECK (preferred_language IN ('English', 'Hindi', 'Hinglish')),
  sample_scripts JSONB NOT NULL DEFAULT '[]'::jsonb,
  style_notes TEXT CHECK (style_notes IS NULL OR char_length(style_notes) <= 1000),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

DROP TRIGGER IF EXISTS trg_voice_profiles_updated_at ON public.channel_voice_profiles;
CREATE TRIGGER trg_voice_profiles_updated_at
  BEFORE UPDATE ON public.channel_voice_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.wavelength_set_updated_at();

-- 6. Lock down RLS & privileges across all backend-only tables
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kv ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.channel_voice_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow all access to users for backend" ON public.users;
DROP POLICY IF EXISTS "Allow all access to kv for backend" ON public.kv;

REVOKE ALL ON TABLE public.users FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.kv FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.projects FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.channel_voice_profiles FROM PUBLIC, anon, authenticated;
