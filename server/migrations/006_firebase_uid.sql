-- Link marketplace profiles to Firebase Authentication.
-- Does not drop auth_user_id. Existing Supabase Auth rows can stay for data history.
-- Apply in the Supabase SQL editor after 005_public_catalog_indexes.sql.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS firebase_uid TEXT;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS email TEXT;

ALTER TABLE public.profiles
  ALTER COLUMN auth_user_id DROP NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS profiles_firebase_uid_key
  ON public.profiles (firebase_uid)
  WHERE firebase_uid IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS profiles_email_key
  ON public.profiles (lower(email))
  WHERE email IS NOT NULL;

-- Copy existing account emails so Firebase can link them without guessing a role.
UPDATE public.profiles AS p
SET email = lower(u.email)
FROM auth.users AS u
WHERE p.auth_user_id = u.id
  AND (p.email IS NULL OR btrim(p.email) = '');
