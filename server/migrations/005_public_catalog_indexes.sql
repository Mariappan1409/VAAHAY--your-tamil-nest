-- Indexes for the public homepage catalog queries.
-- Safe to re-run. Does not change or delete existing data.

-- GET /api/products?status=APPROVED&sort=newest
CREATE INDEX IF NOT EXISTS idx_products_approved_newest
  ON public.products (created_at DESC)
  WHERE status = 'APPROVED';

-- GET /api/products?featured=true (approved featured rows)
CREATE INDEX IF NOT EXISTS idx_products_approved_featured_newest
  ON public.products (created_at DESC)
  WHERE status = 'APPROVED' AND is_featured = true;

-- Primary image lookup used while building product cards
CREATE INDEX IF NOT EXISTS idx_product_images_product_sort
  ON public.product_images (product_id, sort_order);

-- GET /api/banners (active rows ordered for the carousel)
CREATE INDEX IF NOT EXISTS idx_banners_active_sort
  ON public.banners (sort_order)
  WHERE is_active = true;

-- GET /api/products/categories
CREATE INDEX IF NOT EXISTS idx_categories_active_name
  ON public.categories (name)
  WHERE is_active = true;
