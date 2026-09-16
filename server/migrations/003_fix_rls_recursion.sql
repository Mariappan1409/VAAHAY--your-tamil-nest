/**
 * Fix RLS infinite recursion between profiles <-> vendors policies.
 * Safe to re-run. Does not drop tables or data.
 *
 * Run in Supabase SQL Editor AFTER 001_initial_schema.sql.
 */

-- Break recursion: vendors policies must NOT trigger profile policies that re-query vendors.
-- Use SECURITY DEFINER helper functions that bypass RLS when resolving ownership.

CREATE OR REPLACE FUNCTION public.is_vendor_owner(p_vendor_profile_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = p_vendor_profile_id
      AND p.auth_user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.current_vendor_ids()
RETURNS SETOF UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT v.id
  FROM public.vendors v
  JOIN public.profiles p ON p.id = v.profile_id
  WHERE p.auth_user_id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.approved_vendor_profile_ids()
RETURNS SETOF UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT v.profile_id
  FROM public.vendors v
  WHERE v.status = 'APPROVED';
$$;

-- Recreate vendors ownership policy without querying profiles under RLS recursion
DROP POLICY IF EXISTS "vendors_manage_own" ON public.vendors;
CREATE POLICY "vendors_manage_own" ON public.vendors
  FOR ALL TO authenticated
  USING (public.is_vendor_owner(profile_id))
  WITH CHECK (public.is_vendor_owner(profile_id));

-- Recreate profile policies that previously queried vendors under RLS
DROP POLICY IF EXISTS "vendors_read_profiles" ON public.profiles;
CREATE POLICY "vendors_read_profiles" ON public.profiles
  FOR SELECT TO authenticated
  USING (
    auth.uid() = auth_user_id
    OR id IN (SELECT public.approved_vendor_profile_ids())
  );

DROP POLICY IF EXISTS "customers_read_profiles" ON public.profiles;
CREATE POLICY "customers_read_profiles" ON public.profiles
  FOR SELECT TO authenticated
  USING (
    auth.uid() = auth_user_id
    OR id IN (SELECT public.approved_vendor_profile_ids())
  );

DROP POLICY IF EXISTS "anonymous_read_vendor_profiles" ON public.profiles;
CREATE POLICY "anonymous_read_vendor_profiles" ON public.profiles
  FOR SELECT TO anon
  USING (id IN (SELECT public.approved_vendor_profile_ids()));

-- Fix own-profile policies to use auth_user_id (profiles.id != auth.uid())
DROP POLICY IF EXISTS "users_update_own_profile" ON public.profiles;
CREATE POLICY "users_update_own_profile" ON public.profiles
  FOR UPDATE TO authenticated
  USING (auth.uid() = auth_user_id)
  WITH CHECK (auth.uid() = auth_user_id);

-- Ensure service_role full access remains
DROP POLICY IF EXISTS "super_admin_full_access_vendors" ON public.vendors;
CREATE POLICY "super_admin_full_access_vendors" ON public.vendors
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "super_admin_full_access_profiles" ON public.profiles;
CREATE POLICY "super_admin_full_access_profiles" ON public.profiles
  FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Public read of approved vendors (no recursion)
DROP POLICY IF EXISTS "public_read_approved_vendors" ON public.vendors;
CREATE POLICY "public_read_approved_vendors" ON public.vendors
  FOR SELECT TO anon, authenticated
  USING (status = 'APPROVED');

DROP POLICY IF EXISTS "customers_read_approved_vendors" ON public.vendors;
CREATE POLICY "customers_read_approved_vendors" ON public.vendors
  FOR SELECT TO authenticated
  USING (status = 'APPROVED');
