-- ============================================================================
-- 004: Order item status (per-owner processing for multi-vendor orders)
-- Additive only — does NOT drop tables or disable RLS.
-- ============================================================================

ALTER TABLE public.order_items
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'PLACED';

-- Align existing rows with parent order status where present
UPDATE public.order_items oi
SET status = o.status
FROM public.orders o
WHERE oi.order_id = o.id
  AND oi.status = 'PLACED'
  AND o.status IS NOT NULL
  AND o.status <> 'PLACED';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'order_items_status_check'
  ) THEN
    ALTER TABLE public.order_items
      ADD CONSTRAINT order_items_status_check CHECK (status IN (
        'PLACED', 'CONFIRMED', 'PROCESSING', 'PACKED', 'SHIPPED',
        'DELIVERED', 'CANCELLED', 'RETURN_REQUESTED', 'RETURNED', 'REFUNDED'
      ));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_order_items_status ON public.order_items(status);

COMMENT ON COLUMN public.order_items.status IS
  'Per-item fulfillment status; each vendor/platform owner processes only their own items';
