-- ============================================================================
-- 007: Security, RLS, Stock RPC, and Performance Hardening
-- Additive and idempotent. Apply in Supabase SQL Editor after 006_firebase_uid.sql.
-- ============================================================================

-- 1. Remove overly permissive public wishlist_items read policy (leaked user wishlists to anon)
DROP POLICY IF EXISTS "public_read_wishlist_items" ON public.wishlist_items;

-- 2. Prevent self-escalation of profiles.role under direct Supabase authenticated access
DROP POLICY IF EXISTS "users_update_own_profile" ON public.profiles;
CREATE POLICY "users_update_own_profile" ON public.profiles
  FOR UPDATE TO authenticated
  USING (auth.uid() = auth_user_id)
  WITH CHECK (
    auth.uid() = auth_user_id
    AND role = (SELECT p.role FROM public.profiles p WHERE p.id = profiles.id)
  );

-- 3. Restrict direct authenticated inserts on profiles to customer role only
DROP POLICY IF EXISTS "users_insert_own_profile" ON public.profiles;
CREATE POLICY "users_insert_own_profile" ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = auth_user_id
    AND role = 'customer'
  );

-- 4. Fix own-row ownership checks on tables where user_id/customer_id references profiles.id (not auth.users.id)
CREATE OR REPLACE FUNCTION public.current_profile_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM public.profiles WHERE auth_user_id = auth.uid() LIMIT 1;
$$;

DROP POLICY IF EXISTS "users_manage_own_addresses" ON public.addresses;
CREATE POLICY "users_manage_own_addresses" ON public.addresses
  FOR ALL TO authenticated
  USING (user_id = public.current_profile_id())
  WITH CHECK (user_id = public.current_profile_id());

DROP POLICY IF EXISTS "users_manage_own_cart" ON public.cart;
CREATE POLICY "users_manage_own_cart" ON public.cart
  FOR ALL TO authenticated
  USING (user_id = public.current_profile_id())
  WITH CHECK (user_id = public.current_profile_id());

DROP POLICY IF EXISTS "users_manage_own_cart_items" ON public.cart_items;
CREATE POLICY "users_manage_own_cart_items" ON public.cart_items
  FOR ALL TO authenticated
  USING (cart_id IN (SELECT id FROM public.cart WHERE user_id = public.current_profile_id()))
  WITH CHECK (cart_id IN (SELECT id FROM public.cart WHERE user_id = public.current_profile_id()));

DROP POLICY IF EXISTS "users_manage_own_wishlist" ON public.wishlist;
CREATE POLICY "users_manage_own_wishlist" ON public.wishlist
  FOR ALL TO authenticated
  USING (user_id = public.current_profile_id())
  WITH CHECK (user_id = public.current_profile_id());

DROP POLICY IF EXISTS "users_manage_own_wishlist_items" ON public.wishlist_items;
CREATE POLICY "users_manage_own_wishlist_items" ON public.wishlist_items
  FOR ALL TO authenticated
  USING (wishlist_id IN (SELECT id FROM public.wishlist WHERE user_id = public.current_profile_id()))
  WITH CHECK (wishlist_id IN (SELECT id FROM public.wishlist WHERE user_id = public.current_profile_id()));

DROP POLICY IF EXISTS "users_manage_own_notifications" ON public.notifications;
CREATE POLICY "users_manage_own_notifications" ON public.notifications
  FOR ALL TO authenticated
  USING (user_id = public.current_profile_id())
  WITH CHECK (user_id = public.current_profile_id());

DROP POLICY IF EXISTS "customers_read_own_orders" ON public.orders;
CREATE POLICY "customers_read_own_orders" ON public.orders
  FOR SELECT TO authenticated
  USING (customer_id = public.current_profile_id());

DROP POLICY IF EXISTS "customers_read_own_order_items" ON public.order_items;
CREATE POLICY "customers_read_own_order_items" ON public.order_items
  FOR SELECT TO authenticated
  USING (order_id IN (SELECT id FROM public.orders WHERE customer_id = public.current_profile_id()));

DROP POLICY IF EXISTS "customers_read_own_payments" ON public.payments;
CREATE POLICY "customers_read_own_payments" ON public.payments
  FOR SELECT TO authenticated
  USING (order_id IN (SELECT id FROM public.orders WHERE customer_id = public.current_profile_id()));

-- 5. Harden stock RPC functions: validate p_qty > 0 and restrict execution strictly to service_role
CREATE OR REPLACE FUNCTION public.decrement_product_stock(
  p_product_id UUID,
  p_qty INT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_qty IS NULL OR p_qty <= 0 THEN
    RAISE EXCEPTION 'Quantity must be positive';
  END IF;

  UPDATE public.products
  SET stock = stock - p_qty, updated_at = NOW()
  WHERE id = p_product_id
    AND stock >= p_qty;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Insufficient stock for product %', p_product_id;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.increment_product_stock(
  p_product_id UUID,
  p_qty INT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_qty IS NULL OR p_qty <= 0 THEN
    RAISE EXCEPTION 'Quantity must be positive';
  END IF;

  UPDATE public.products
  SET stock = stock + p_qty, updated_at = NOW()
  WHERE id = p_product_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.decrement_variant_stock(
  p_variant_id UUID,
  p_qty INT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_qty IS NULL OR p_qty <= 0 THEN
    RAISE EXCEPTION 'Quantity must be positive';
  END IF;

  UPDATE public.product_variants
  SET stock = stock - p_qty
  WHERE id = p_variant_id
    AND stock >= p_qty;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Insufficient stock for variant %', p_variant_id;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.increment_variant_stock(
  p_variant_id UUID,
  p_qty INT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_qty IS NULL OR p_qty <= 0 THEN
    RAISE EXCEPTION 'Quantity must be positive';
  END IF;

  UPDATE public.product_variants
  SET stock = stock + p_qty
  WHERE id = p_variant_id;
END;
$$;

REVOKE ALL ON FUNCTION public.decrement_product_stock(UUID, INT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.increment_product_stock(UUID, INT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.decrement_variant_stock(UUID, INT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.increment_variant_stock(UUID, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.decrement_product_stock(UUID, INT) TO service_role;
GRANT EXECUTE ON FUNCTION public.increment_product_stock(UUID, INT) TO service_role;
GRANT EXECUTE ON FUNCTION public.decrement_variant_stock(UUID, INT) TO service_role;
GRANT EXECUTE ON FUNCTION public.increment_variant_stock(UUID, INT) TO service_role;

-- 6. Performance indexes for high-traffic queries
CREATE INDEX IF NOT EXISTS idx_orders_customer_created
  ON public.orders (customer_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_order_items_vendor_created
  ON public.order_items (vendor_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_reviews_product_status_created
  ON public.reviews (product_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread_created
  ON public.notifications (user_id, read, created_at DESC);
