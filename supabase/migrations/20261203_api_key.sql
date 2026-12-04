-- Add CLI sync API key to profiles.
-- Run in the Supabase SQL editor before deploying the audits function.
ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS api_key text UNIQUE;

CREATE INDEX IF NOT EXISTS profiles_api_key_idx ON profiles (api_key);
