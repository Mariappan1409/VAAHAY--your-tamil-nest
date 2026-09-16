/**
 * VAAHAY Supabase RPC Functions
 *
 * These are stored procedures for atomic stock operations.
 * Run this migration in the Supabase SQL Editor AFTER 001_initial_schema.sql
 */

-- ============================================================================
-- ATOMIC STOCK DECREMENT
-- ============================================================================

CREATE OR REPLACE FUNCTION public.decrement_product_stock(
 p_product_id UUID,
 p_qty INT
)
RETURNS VOID AS $$
BEGIN
 UPDATE public.products
 SET stock = stock - p_qty
 WHERE id = p_product_id
 AND stock >= p_qty;

 IF NOT FOUND THEN
 RAISE EXCEPTION 'Insufficient stock for product %', p_product_id;
 END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION public.decrement_product_stock IS 'Atomically decrement product stock, raises error if insufficient';

-- ============================================================================

CREATE OR REPLACE FUNCTION public.decrement_variant_stock(
 p_variant_id UUID,
 p_qty INT
)
RETURNS VOID AS $$
BEGIN
 UPDATE public.product_variants
 SET stock = stock - p_qty
 WHERE id = p_variant_id
 AND stock >= p_qty;

 IF NOT FOUND THEN
 RAISE EXCEPTION 'Insufficient stock for variant %', p_variant_id;
 END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION public.decrement_variant_stock IS 'Atomically decrement variant stock, raises error if insufficient';

-- ============================================================================
-- ATOMIC STOCK INCREMENT (for cancellations/returns)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.increment_product_stock(
 p_product_id UUID,
 p_qty INT
)
RETURNS VOID AS $$
BEGIN
 UPDATE public.products
 SET stock = stock + p_qty
 WHERE id = p_product_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================

CREATE OR REPLACE FUNCTION public.increment_variant_stock(
 p_variant_id UUID,
 p_qty INT
)
RETURNS VOID AS $$
BEGIN
 UPDATE public.product_variants
 SET stock = stock + p_qty
 WHERE id = p_variant_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- HELPER: Get product with vendor commission rate
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_product_with_commission(
 p_product_id UUID
)
RETURNS TABLE (
 product_id UUID,
 product_name TEXT,
 unit_price DECIMAL,
 stock INT,
 vendor_id UUID,
 commission_rate DECIMAL
) AS $$
BEGIN
 RETURN QUERY
 SELECT
 p.id,
 p.name,
 p.price,
 p.stock,
 p.vendor_id,
 COALESCE(v.commission_rate, 10.0)
 FROM public.products p
 LEFT JOIN public.vendors v ON v.id = p.vendor_id
 WHERE p.id = p_product_id;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;
