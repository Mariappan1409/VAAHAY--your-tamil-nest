-- ============================================================================
-- VAAHAY Multi-Vendor Marketplace
-- Initial Database Schema Migration (001)
-- Supabase PostgreSQL
-- ============================================================================

-- ============================================================================
-- UTILITY FUNCTIONS
-- ============================================================================

-- Function to automatically update updated_at timestamp
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
 NEW.updated_at = NOW();
 RETURN NEW;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION public.update_updated_at_column() IS 'Trigger function to auto-update updated_at on row modification';


-- ============================================================================
-- TABLE 1: PROFILES
-- Extended user profiles linked to Supabase Auth
-- ============================================================================

CREATE TABLE public.profiles (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 auth_user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
 full_name TEXT,
 phone TEXT,
 avatar_url TEXT,
 role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'vendor', 'super_admin')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.profiles IS 'Extended user profiles linked to Supabase Auth';
COMMENT ON COLUMN public.profiles.id IS 'Primary key UUID';
COMMENT ON COLUMN public.profiles.auth_user_id IS 'Reference to auth.users for Supabase Auth integration';
COMMENT ON COLUMN public.profiles.role IS 'User role: customer, vendor, or super_admin';

CREATE INDEX idx_profiles_auth_user_id ON public.profiles(auth_user_id);
CREATE INDEX idx_profiles_role ON public.profiles(role);
CREATE INDEX idx_profiles_phone ON public.profiles(phone);

-- RLS
-- NOTE: Policies that reference public.vendors are created AFTER the vendors table
-- so this migration can run on a fresh empty database.
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Super admins can do everything
CREATE POLICY "super_admin_full_access_profiles" ON public.profiles
 FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Users can update their own profile
CREATE POLICY "users_update_own_profile" ON public.profiles
 FOR UPDATE TO authenticated
 USING (auth.uid() = id)
 WITH CHECK (auth.uid() = id);

-- Users can insert their own profile
CREATE POLICY "users_insert_own_profile" ON public.profiles
 FOR INSERT TO authenticated
 WITH CHECK (auth.uid() = auth_user_id);


-- ============================================================================
-- TABLE 2: VENDORS
-- Vendor store information
-- ============================================================================

CREATE TABLE public.vendors (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 profile_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
 store_name TEXT NOT NULL,
 store_slug TEXT NOT NULL UNIQUE,
 description TEXT,
 logo_url TEXT,
 banner_url TEXT,
 country TEXT NOT NULL DEFAULT 'India',
 state TEXT,
 city TEXT,
 address TEXT,
 business_type TEXT,
 business_name TEXT,
 tax_number TEXT,
 status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED', 'BLOCKED')),
 rejection_reason TEXT,
 commission_rate DECIMAL(5, 2) NOT NULL DEFAULT 10.00,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.vendors IS 'Vendor store information and status';
COMMENT ON COLUMN public.vendors.store_slug IS 'URL-friendly unique slug for vendor store';
COMMENT ON COLUMN public.vendors.commission_rate IS 'Platform commission rate percentage';

CREATE INDEX idx_vendors_profile_id ON public.vendors(profile_id);
CREATE INDEX idx_vendors_slug ON public.vendors(store_slug);
CREATE INDEX idx_vendors_status ON public.vendors(status);
CREATE INDEX idx_vendors_country ON public.vendors(country);

-- RLS
ALTER TABLE public.vendors ENABLE ROW LEVEL SECURITY;

CREATE POLICY "super_admin_full_access_vendors" ON public.vendors
 FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Vendors can read/update their own record
CREATE POLICY "vendors_manage_own" ON public.vendors
 FOR ALL TO authenticated
 USING (
 EXISTS (
 SELECT 1 FROM public.profiles p
 WHERE p.id = profile_id
 AND p.auth_user_id = auth.uid()
 )
 ) WITH CHECK (
 EXISTS (
 SELECT 1 FROM public.profiles p
 WHERE p.id = profile_id
 AND p.auth_user_id = auth.uid()
 )
 );

-- Public can read approved vendors
CREATE POLICY "public_read_approved_vendors" ON public.vendors
 FOR SELECT TO anon, authenticated
 USING (status = 'APPROVED');

-- Customers can read approved vendors (explicit)
CREATE POLICY "customers_read_approved_vendors" ON public.vendors
 FOR SELECT TO authenticated
 USING (status = 'APPROVED');

-- Deferred profiles policies that depend on public.vendors (must come after vendors exists)
CREATE POLICY "vendors_read_profiles" ON public.profiles
 FOR SELECT TO authenticated
 USING (
 EXISTS (
 SELECT 1 FROM public.vendors v
 WHERE v.profile_id = auth.uid()
 AND v.status = 'APPROVED'
 )
 OR auth.uid() = id
 );

CREATE POLICY "customers_read_profiles" ON public.profiles
 FOR SELECT TO authenticated
 USING (
 auth.uid() = id
 OR id IN (
 SELECT v.profile_id
 FROM public.vendors v
 WHERE v.status = 'APPROVED'
 )
 );

CREATE POLICY "anonymous_read_vendor_profiles" ON public.profiles
 FOR SELECT TO anon
 USING (
 id IN (
 SELECT v.profile_id
 FROM public.vendors v
 WHERE v.status = 'APPROVED'
 )
 );


-- ============================================================================
-- TABLE 3: VENDOR DOCUMENTS
-- Vendor verification documents
-- ============================================================================

CREATE TABLE public.vendor_documents (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 vendor_id UUID NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
 document_type TEXT NOT NULL CHECK (document_type IN (
 'gst_certificate', 'pan_card', 'aadhar_card', 'business_registration',
 'address_proof', 'bank_statement', 'other'
 )),
 file_url TEXT NOT NULL,
 verified BOOLEAN NOT NULL DEFAULT false,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.vendor_documents IS 'Vendor verification documents';
COMMENT ON COLUMN public.vendor_documents.verified IS 'Whether document has been verified by admin';

CREATE INDEX idx_vendor_documents_vendor_id ON public.vendor_documents(vendor_id);

-- RLS
ALTER TABLE public.vendor_documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "super_admin_full_access_vendor_docs" ON public.vendor_documents
 FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "vendors_manage_own_docs" ON public.vendor_documents
 FOR ALL TO authenticated
 USING (
 vendor_id IN (
 SELECT v.id FROM public.vendors v
 JOIN public.profiles p ON v.profile_id = p.id
 WHERE p.auth_user_id = auth.uid()
 )
 ) WITH CHECK (
 vendor_id IN (
 SELECT v.id FROM public.vendors v
 JOIN public.profiles p ON v.profile_id = p.id
 WHERE p.auth_user_id = auth.uid()
 )
 );


-- ============================================================================
-- TABLE 4: CATEGORIES
-- Product categories (supports hierarchy via parent_id)
-- ============================================================================

CREATE TABLE public.categories (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 name TEXT NOT NULL,
 slug TEXT NOT NULL UNIQUE,
 description TEXT,
 image_url TEXT,
 parent_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
 sort_order INTEGER NOT NULL DEFAULT 0,
 is_active BOOLEAN NOT NULL DEFAULT true,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.categories IS 'Product categories with optional hierarchy';
COMMENT ON COLUMN public.categories.parent_id IS 'Null for top-level categories, references parent for subcategories';

CREATE INDEX idx_categories_slug ON public.categories(slug);
CREATE INDEX idx_categories_parent_id ON public.categories(parent_id);
CREATE INDEX idx_categories_is_active ON public.categories(is_active);
CREATE INDEX idx_categories_sort_order ON public.categories(sort_order);

-- RLS
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "super_admin_full_access_categories" ON public.categories
 FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "public_read_active_categories" ON public.categories
 FOR SELECT TO anon, authenticated
 USING (is_active = true);

CREATE POLICY "vendors_read_active_categories" ON public.categories
 FOR SELECT TO authenticated
 USING (is_active = true);


-- ============================================================================
-- TABLE 5: PRODUCTS
-- Products listed by vendors
-- ============================================================================

CREATE TABLE public.products (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 vendor_id UUID NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
 category_id UUID NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
 name TEXT NOT NULL,
 slug TEXT NOT NULL,
 short_description TEXT,
 description TEXT,
 sku TEXT,
 price DECIMAL(10, 2) NOT NULL CHECK (price >= 0),
 compare_price DECIMAL(10, 2) CHECK (compare_price >= 0),
 stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
 low_stock_threshold INTEGER NOT NULL DEFAULT 10 CHECK (low_stock_threshold >= 0),
 weight DECIMAL(8, 2),
 status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN (
 'DRAFT', 'PENDING_REVIEW', 'APPROVED', 'REJECTED', 'DISABLED', 'OUT_OF_STOCK'
 )),
 rejection_reason TEXT,
 country_of_origin TEXT,
 is_featured BOOLEAN NOT NULL DEFAULT false,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 UNIQUE(vendor_id, slug)
);

COMMENT ON TABLE public.products IS 'Products listed by vendors';
COMMENT ON COLUMN public.products.compare_price IS 'Original price for showing discounts';
COMMENT ON COLUMN public.products.status IS 'Product approval workflow status';

CREATE INDEX idx_products_vendor_id ON public.products(vendor_id);
CREATE INDEX idx_products_category_id ON public.products(category_id);
CREATE INDEX idx_products_status ON public.products(status);
CREATE INDEX idx_products_slug ON public.products(slug);
CREATE INDEX idx_products_is_featured ON public.products(is_featured);
CREATE INDEX idx_products_created_at ON public.products(created_at DESC);

-- RLS
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;

CREATE POLICY "super_admin_full_access_products" ON public.products
 FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Vendors can manage their own products
CREATE POLICY "vendors_manage_own_products" ON public.products
 FOR ALL TO authenticated
 USING (
 vendor_id IN (
 SELECT v.id FROM public.vendors v
 JOIN public.profiles p ON v.profile_id = p.id
 WHERE p.auth_user_id = auth.uid()
 )
 ) WITH CHECK (
 vendor_id IN (
 SELECT v.id FROM public.vendors v
 JOIN public.profiles p ON v.profile_id = p.id
 WHERE p.auth_user_id = auth.uid()
 )
 );

-- Public can read approved products
CREATE POLICY "public_read_approved_products" ON public.products
 FOR SELECT TO anon, authenticated
 USING (status = 'APPROVED');

-- Customers can read approved products (explicit)
CREATE POLICY "customers_read_approved_products" ON public.products
 FOR SELECT TO authenticated
 USING (status = 'APPROVED');


-- ============================================================================
-- TABLE 6: PRODUCT IMAGES
-- Images for products
-- ============================================================================

CREATE TABLE public.product_images (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
 image_url TEXT NOT NULL,
 alt_text TEXT,
 sort_order INTEGER NOT NULL DEFAULT 0,
 is_primary BOOLEAN NOT NULL DEFAULT false
);

COMMENT ON TABLE public.product_images IS 'Product images with sort order';

CREATE INDEX idx_product_images_product_id ON public.product_images(product_id);

-- RLS
ALTER TABLE public.product_images ENABLE ROW LEVEL SECURITY;

CREATE POLICY "super_admin_full_access_product_images" ON public.product_images
 FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "public_read_product_images" ON public.product_images
 FOR SELECT TO anon, authenticated
 USING (
 product_id IN (
 SELECT id FROM public.products WHERE status = 'APPROVED'
 )
 );

CREATE POLICY "vendors_manage_product_images" ON public.product_images
 FOR ALL TO authenticated
 USING (
 product_id IN (
 SELECT p.id FROM public.products p
 JOIN public.vendors v ON p.vendor_id = v.id
 JOIN public.profiles pr ON v.profile_id = pr.id
 WHERE pr.auth_user_id = auth.uid()
 )
 ) WITH CHECK (
 product_id IN (
 SELECT p.id FROM public.products p
 JOIN public.vendors v ON p.vendor_id = v.id
 JOIN public.profiles pr ON v.profile_id = pr.id
 WHERE pr.auth_user_id = auth.uid()
 )
 );


-- ============================================================================
-- TABLE 7: PRODUCT VARIANTS
-- Product variants (size, color, etc.)
-- ============================================================================

CREATE TABLE public.product_variants (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
 name TEXT NOT NULL,
 value TEXT NOT NULL,
 price_adjustment DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
 stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
 sku TEXT
);

COMMENT ON TABLE public.product_variants IS 'Product variants like size, color, etc.';

CREATE INDEX idx_product_variants_product_id ON public.product_variants(product_id);

-- RLS
ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;

CREATE POLICY "super_admin_full_access_variants" ON public.product_variants
 FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "public_read_product_variants" ON public.product_variants
 FOR SELECT TO anon, authenticated
 USING (
 product_id IN (
 SELECT id FROM public.products WHERE status = 'APPROVED'
 )
 );

CREATE POLICY "vendors_manage_variants" ON public.product_variants
 FOR ALL TO authenticated
 USING (
 product_id IN (
 SELECT p.id FROM public.products p
 JOIN public.vendors v ON p.vendor_id = v.id
 JOIN public.profiles pr ON v.profile_id = pr.id
 WHERE pr.auth_user_id = auth.uid()
 )
 ) WITH CHECK (
 product_id IN (
 SELECT p.id FROM public.products p
 JOIN public.vendors v ON p.vendor_id = v.id
 JOIN public.profiles pr ON v.profile_id = pr.id
 WHERE pr.auth_user_id = auth.uid()
 )
 );


-- ============================================================================
-- TABLE 8: INVENTORY TRANSACTIONS
-- Tracks inventory changes
-- ============================================================================

CREATE TABLE public.inventory_transactions (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
 vendor_id UUID NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
 type TEXT NOT NULL CHECK (type IN ('SALE', 'RESTOCK', 'ADJUSTMENT', 'RETURN')),
 quantity INTEGER NOT NULL,
 reference_id UUID,
 notes TEXT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.inventory_transactions IS 'Inventory transaction log';

CREATE INDEX idx_inventory_transactions_product_id ON public.inventory_transactions(product_id);
CREATE INDEX idx_inventory_transactions_vendor_id ON public.inventory_transactions(vendor_id);
CREATE INDEX idx_inventory_transactions_created_at ON public.inventory_transactions(created_at DESC);

-- RLS
ALTER TABLE public.inventory_transactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "super_admin_full_access_inventory" ON public.inventory_transactions
 FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "vendors_read_own_inventory" ON public.inventory_transactions
 FOR SELECT TO authenticated
 USING (
 vendor_id IN (
 SELECT v.id FROM public.vendors v
 JOIN public.profiles p ON v.profile_id = p.id
 WHERE p.auth_user_id = auth.uid()
 )
 );


-- ============================================================================
-- TABLE 9: ADDRESSES
-- User shipping/billing addresses
-- ============================================================================

CREATE TABLE public.addresses (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 full_name TEXT NOT NULL,
 phone TEXT NOT NULL,
 address_line1 TEXT NOT NULL,
 address_line2 TEXT,
 city TEXT NOT NULL,
 state TEXT NOT NULL,
 country TEXT NOT NULL DEFAULT 'India',
 postal_code TEXT NOT NULL,
 is_default BOOLEAN NOT NULL DEFAULT false,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.addresses IS 'User addresses for shipping and billing';

CREATE INDEX idx_addresses_user_id ON public.addresses(user_id);

-- RLS
ALTER TABLE public.addresses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "super_admin_full_access_addresses" ON public.addresses
 FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "users_manage_own_addresses" ON public.addresses
 FOR ALL TO authenticated
 USING (user_id = auth.uid())
 WITH CHECK (user_id = auth.uid());


-- ============================================================================
-- TABLE 10: CART
-- Shopping cart per user
-- ============================================================================

CREATE TABLE public.cart (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.cart IS 'Shopping cart, one per user';

CREATE INDEX idx_cart_user_id ON public.cart(user_id);

-- RLS
ALTER TABLE public.cart ENABLE ROW LEVEL SECURITY;

CREATE POLICY "super_admin_full_access_cart" ON public.cart
 FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "users_manage_own_cart" ON public.cart
 FOR ALL TO authenticated
 USING (user_id = auth.uid())
 WITH CHECK (user_id = auth.uid());


-- ============================================================================
-- TABLE 11: CART ITEMS
-- Items in shopping cart
-- ============================================================================

CREATE TABLE public.cart_items (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 cart_id UUID NOT NULL REFERENCES public.cart(id) ON DELETE CASCADE,
 product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
 vendor_id UUID NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
 quantity INTEGER NOT NULL CHECK (quantity > 0),
 unit_price DECIMAL(10, 2) NOT NULL CHECK (unit_price >= 0),
 subtotal DECIMAL(10, 2) NOT NULL CHECK (subtotal >= 0),
 UNIQUE(cart_id, product_id)
);

COMMENT ON TABLE public.cart_items IS 'Shopping cart items';

CREATE INDEX idx_cart_items_cart_id ON public.cart_items(cart_id);
CREATE INDEX idx_cart_items_product_id ON public.cart_items(product_id);

-- Trigger to update subtotal
CREATE OR REPLACE FUNCTION public.update_cart_item_subtotal()
RETURNS TRIGGER AS $$
BEGIN
 NEW.subtotal = NEW.quantity * NEW.unit_price;
 RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER trigger_update_cart_item_subtotal
 BEFORE INSERT OR UPDATE OF quantity, unit_price ON public.cart_items
 FOR EACH ROW EXECUTE FUNCTION public.update_cart_item_subtotal();

-- RLS
ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "super_admin_full_access_cart_items" ON public.cart_items
 FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "users_manage_own_cart_items" ON public.cart_items
 FOR ALL TO authenticated
 USING (
 cart_id IN (
 SELECT id FROM public.cart WHERE user_id = auth.uid()
 )
 ) WITH CHECK (
 cart_id IN (
 SELECT id FROM public.cart WHERE user_id = auth.uid()
 )
 );


-- ============================================================================
-- TABLE 12: WISHLIST
-- User wishlist
-- ============================================================================

CREATE TABLE public.wishlist (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.wishlist IS 'User wishlist, one per user';

CREATE INDEX idx_wishlist_user_id ON public.wishlist(user_id);

-- RLS
ALTER TABLE public.wishlist ENABLE ROW LEVEL SECURITY;

CREATE POLICY "super_admin_full_access_wishlist" ON public.wishlist
 FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "users_manage_own_wishlist" ON public.wishlist
 FOR ALL TO authenticated
 USING (user_id = auth.uid())
 WITH CHECK (user_id = auth.uid());


-- ============================================================================
-- TABLE 13: WISHLIST ITEMS
-- Items in wishlist
-- ============================================================================

CREATE TABLE public.wishlist_items (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 wishlist_id UUID NOT NULL REFERENCES public.wishlist(id) ON DELETE CASCADE,
 product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 UNIQUE(wishlist_id, product_id)
);

COMMENT ON TABLE public.wishlist_items IS 'Wishlist items';

CREATE INDEX idx_wishlist_items_wishlist_id ON public.wishlist_items(wishlist_id);
CREATE INDEX idx_wishlist_items_product_id ON public.wishlist_items(product_id);

-- RLS
ALTER TABLE public.wishlist_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "super_admin_full_access_wishlist_items" ON public.wishlist_items
 FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "users_manage_own_wishlist_items" ON public.wishlist_items
 FOR ALL TO authenticated
 USING (
 wishlist_id IN (
 SELECT id FROM public.wishlist WHERE user_id = auth.uid()
 )
 ) WITH CHECK (
 wishlist_id IN (
 SELECT id FROM public.wishlist WHERE user_id = auth.uid()
 )
 );

CREATE POLICY "public_read_wishlist_items" ON public.wishlist_items
 FOR SELECT TO anon, authenticated
 USING (
 product_id IN (
 SELECT id FROM public.products WHERE status = 'APPROVED'
 )
 );


-- ============================================================================
-- TABLE 14: ORDERS
-- Customer orders
-- ============================================================================

CREATE TABLE public.orders (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 order_number TEXT NOT NULL UNIQUE,
 customer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 status TEXT NOT NULL DEFAULT 'PLACED' CHECK (status IN (
 'PLACED', 'CONFIRMED', 'PROCESSING', 'PACKED', 'SHIPPED',
 'DELIVERED', 'CANCELLED', 'RETURN_REQUESTED', 'RETURNED', 'REFUNDED'
 )),
 subtotal DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
 discount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
 shipping DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
 tax DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
 total DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
 shipping_address JSONB NOT NULL,
 billing_address JSONB NOT NULL,
 payment_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (payment_status IN ('PENDING', 'PAID', 'FAILED', 'REFUNDED')),
 payment_method TEXT,
 notes TEXT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.orders IS 'Customer orders';
COMMENT ON COLUMN public.orders.shipping_address IS 'JSON object with shipping address details';
COMMENT ON COLUMN public.orders.billing_address IS 'JSON object with billing address details';

CREATE INDEX idx_orders_customer_id ON public.orders(customer_id);
CREATE INDEX idx_orders_status ON public.orders(status);
CREATE INDEX idx_orders_payment_status ON public.orders(payment_status);
CREATE INDEX idx_orders_created_at ON public.orders(created_at DESC);
CREATE INDEX idx_orders_order_number ON public.orders(order_number);

-- RLS
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "super_admin_full_access_orders" ON public.orders
 FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Customers can read their own orders
CREATE POLICY "customers_read_own_orders" ON public.orders
 FOR SELECT TO authenticated
 USING (customer_id = auth.uid());

-- Customers can update their own orders (for cancellation)
CREATE POLICY "customers_update_own_orders" ON public.orders
 FOR UPDATE TO authenticated
 USING (customer_id = auth.uid() AND status IN ('PLACED', 'PENDING'))
 WITH CHECK (customer_id = auth.uid());

-- NOTE: Vendor order policies that reference public.order_items are created
-- AFTER AFTER order_items exists (see below).


-- ============================================================================
-- TABLE 15: ORDER ITEMS
-- Individual items within an order (split by vendor)
-- ============================================================================

CREATE TABLE public.order_items (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
 vendor_id UUID NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
 product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
 product_name TEXT NOT NULL,
 product_image TEXT,
 quantity INTEGER NOT NULL CHECK (quantity > 0),
 unit_price DECIMAL(10, 2) NOT NULL CHECK (unit_price >= 0),
 subtotal DECIMAL(10, 2) NOT NULL CHECK (subtotal >= 0),
 commission_rate DECIMAL(5, 2) NOT NULL,
 commission_amount DECIMAL(10, 2) NOT NULL,
 vendor_earning DECIMAL(10, 2) NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.order_items IS 'Individual order items, one per vendor per order';

CREATE INDEX idx_order_items_order_id ON public.order_items(order_id);
CREATE INDEX idx_order_items_vendor_id ON public.order_items(vendor_id);
CREATE INDEX idx_order_items_product_id ON public.order_items(product_id);

-- RLS
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "super_admin_full_access_order_items" ON public.order_items
 FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Customers can read order items for their own orders
CREATE POLICY "customers_read_own_order_items" ON public.order_items
 FOR SELECT TO authenticated
 USING (
 order_id IN (
 SELECT id FROM public.orders WHERE customer_id = auth.uid()
 )
 );

-- Vendors can read/update their own order items
CREATE POLICY "vendors_read_own_order_items" ON public.order_items
 FOR SELECT TO authenticated
 USING (
 vendor_id IN (
 SELECT v.id FROM public.vendors v
 JOIN public.profiles p ON v.profile_id = p.id
 WHERE p.auth_user_id = auth.uid()
 )
 );

CREATE POLICY "vendors_update_own_order_items" ON public.order_items
 FOR UPDATE TO authenticated
 USING (
 vendor_id IN (
 SELECT v.id FROM public.vendors v
 JOIN public.profiles p ON v.profile_id = p.id
 WHERE p.auth_user_id = auth.uid()
 )
 );

-- Deferred orders policies that depend on public.order_items
CREATE POLICY "vendors_read_own_orders" ON public.orders
 FOR SELECT TO authenticated
 USING (
 id IN (
 SELECT oi.order_id FROM public.order_items oi
 JOIN public.vendors v ON oi.vendor_id = v.id
 JOIN public.profiles p ON v.profile_id = p.id
 WHERE p.auth_user_id = auth.uid()
 )
 );

CREATE POLICY "vendors_update_order_status" ON public.orders
 FOR UPDATE TO authenticated
 USING (
 id IN (
 SELECT oi.order_id FROM public.order_items oi
 JOIN public.vendors v ON oi.vendor_id = v.id
 JOIN public.profiles p ON v.profile_id = p.id
 WHERE p.auth_user_id = auth.uid()
 )
 ) WITH CHECK (
 id IN (
 SELECT oi.order_id FROM public.order_items oi
 JOIN public.vendors v ON oi.vendor_id = v.id
 JOIN public.profiles p ON v.profile_id = p.id
 WHERE p.auth_user_id = auth.uid()
 )
 );


-- ============================================================================
-- TABLE 16: PAYMENTS
-- Payment transactions
-- ============================================================================

CREATE TABLE public.payments (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
 amount DECIMAL(12, 2) NOT NULL CHECK (amount > 0),
 method TEXT NOT NULL CHECK (method IN (
 'credit_card', 'debit_card', 'upi', 'net_banking',
 'wallet', 'cod', 'other'
 )),
 status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'SUCCESS', 'FAILED', 'CANCELLED', 'REFUNDED')),
 transaction_id TEXT,
 gateway_response JSONB,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.payments IS 'Payment transactions for orders';
COMMENT ON COLUMN public.payments.transaction_id IS 'Payment gateway transaction reference ID';
COMMENT ON COLUMN public.payments.gateway_response IS 'Raw response from payment gateway (no card data stored)';

CREATE INDEX idx_payments_order_id ON public.payments(order_id);
CREATE INDEX idx_payments_transaction_id ON public.payments(transaction_id);
CREATE INDEX idx_payments_status ON public.payments(status);

-- RLS
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "super_admin_full_access_payments" ON public.payments
 FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Customers can read payments for their own orders
CREATE POLICY "customers_read_own_payments" ON public.payments
 FOR SELECT TO authenticated
 USING (
 order_id IN (
 SELECT id FROM public.orders WHERE customer_id = auth.uid()
 )
 );

-- Vendors can read payments for orders containing their items
CREATE POLICY "vendors_read_order_payments" ON public.payments
 FOR SELECT TO authenticated
 USING (
 order_id IN (
 SELECT oi.order_id FROM public.order_items oi
 JOIN public.vendors v ON oi.vendor_id = v.id
 JOIN public.profiles p ON v.profile_id = p.id
 WHERE p.auth_user_id = auth.uid()
 )
 );


-- ============================================================================
-- TABLE 17: COMMISSIONS
-- Platform commission records per order item
-- ============================================================================

CREATE TABLE public.commissions (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 order_item_id UUID NOT NULL REFERENCES public.order_items(id) ON DELETE CASCADE,
 vendor_id UUID NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
 order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
 gross_amount DECIMAL(12, 2) NOT NULL,
 commission_rate DECIMAL(5, 2) NOT NULL,
 commission_amount DECIMAL(12, 2) NOT NULL,
 vendor_amount DECIMAL(12, 2) NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.commissions IS 'Platform commission records for order items';

CREATE INDEX idx_commissions_order_item_id ON public.commissions(order_item_id);
CREATE INDEX idx_commissions_vendor_id ON public.commissions(vendor_id);
CREATE INDEX idx_commissions_order_id ON public.commissions(order_id);

-- RLS
ALTER TABLE public.commissions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "super_admin_full_access_commissions" ON public.commissions
 FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "vendors_read_own_commissions" ON public.commissions
 FOR SELECT TO authenticated
 USING (
 vendor_id IN (
 SELECT v.id FROM public.vendors v
 JOIN public.profiles p ON v.profile_id = p.id
 WHERE p.auth_user_id = auth.uid()
 )
 );


-- ============================================================================
-- TABLE 18: VENDOR LEDGER
-- Financial ledger for vendors
-- ============================================================================

CREATE TABLE public.vendor_ledger (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 vendor_id UUID NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
 type TEXT NOT NULL CHECK (type IN ('SALE', 'COMMISSION', 'REFUND', 'PAYOUT', 'ADJUSTMENT')),
 amount DECIMAL(12, 2) NOT NULL,
 reference_type TEXT,
 reference_id UUID,
 description TEXT NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.vendor_ledger IS 'Financial ledger entries for vendors';

CREATE INDEX idx_vendor_ledger_vendor_id ON public.vendor_ledger(vendor_id);
CREATE INDEX idx_vendor_ledger_type ON public.vendor_ledger(type);
CREATE INDEX idx_vendor_ledger_created_at ON public.vendor_ledger(created_at DESC);

-- RLS
ALTER TABLE public.vendor_ledger ENABLE ROW LEVEL SECURITY;

CREATE POLICY "super_admin_full_access_ledger" ON public.vendor_ledger
 FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "vendors_read_own_ledger" ON public.vendor_ledger
 FOR SELECT TO authenticated
 USING (
 vendor_id IN (
 SELECT v.id FROM public.vendors v
 JOIN public.profiles p ON v.profile_id = p.id
 WHERE p.auth_user_id = auth.uid()
 )
 );


-- ============================================================================
-- TABLE 19: PAYOUTS
-- Vendor payout requests
-- ============================================================================

CREATE TABLE public.payouts (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 vendor_id UUID NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
 amount DECIMAL(12, 2) NOT NULL CHECK (amount > 0),
 status TEXT NOT NULL DEFAULT 'REQUESTED' CHECK (status IN (
 'REQUESTED', 'APPROVED', 'PROCESSING', 'PAID', 'REJECTED'
 )),
 requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 approved_at TIMESTAMPTZ,
 paid_at TIMESTAMPTZ,
 rejection_reason TEXT,
 notes TEXT
);

COMMENT ON TABLE public.payouts IS 'Vendor payout requests';

CREATE INDEX idx_payouts_vendor_id ON public.payouts(vendor_id);
CREATE INDEX idx_payouts_status ON public.payouts(status);
CREATE INDEX idx_payouts_requested_at ON public.payouts(requested_at DESC);

-- RLS
ALTER TABLE public.payouts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "super_admin_full_access_payouts" ON public.payouts
 FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "vendors_manage_own_payouts" ON public.payouts
 FOR ALL TO authenticated
 USING (
 vendor_id IN (
 SELECT v.id FROM public.vendors v
 JOIN public.profiles p ON v.profile_id = p.id
 WHERE p.auth_user_id = auth.uid()
 )
 ) WITH CHECK (
 vendor_id IN (
 SELECT v.id FROM public.vendors v
 JOIN public.profiles p ON v.profile_id = p.id
 WHERE p.auth_user_id = auth.uid()
 )
 );


-- ============================================================================
-- TABLE 20: REVIEWS
-- Product and vendor reviews
-- ============================================================================

CREATE TABLE public.reviews (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
 customer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 vendor_id UUID NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
 order_item_id UUID REFERENCES public.order_items(id) ON DELETE SET NULL,
 rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
 title TEXT,
 comment TEXT,
 is_verified_purchase BOOLEAN NOT NULL DEFAULT false,
 vendor_reply TEXT,
 vendor_replied_at TIMESTAMPTZ,
 status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'FLAGGED')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 UNIQUE(product_id, customer_id, order_item_id)
);

COMMENT ON TABLE public.reviews IS 'Product and vendor reviews from customers';
COMMENT ON COLUMN public.reviews.rating IS 'Rating from 1 to 5';

CREATE INDEX idx_reviews_product_id ON public.reviews(product_id);
CREATE INDEX idx_reviews_customer_id ON public.reviews(customer_id);
CREATE INDEX idx_reviews_vendor_id ON public.reviews(vendor_id);
CREATE INDEX idx_reviews_status ON public.reviews(status);
CREATE INDEX idx_reviews_created_at ON public.reviews(created_at DESC);

-- RLS
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;

CREATE POLICY "super_admin_full_access_reviews" ON public.reviews
 FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Public can read approved reviews
CREATE POLICY "public_read_approved_reviews" ON public.reviews
 FOR SELECT TO anon, authenticated
 USING (status = 'APPROVED');

-- Customers can create reviews for their own purchases
CREATE POLICY "customers_create_reviews" ON public.reviews
 FOR INSERT TO authenticated
 WITH CHECK (
 customer_id = auth.uid()
 AND order_item_id IN (
 SELECT oi.id FROM public.order_items oi
 JOIN public.orders o ON oi.order_id = o.id
 WHERE o.customer_id = auth.uid()
 AND o.status IN ('DELIVERED', 'RETURNED')
 )
 );

-- Customers can update their own pending reviews
CREATE POLICY "customers_update_own_reviews" ON public.reviews
 FOR UPDATE TO authenticated
 USING (customer_id = auth.uid() AND status = 'PENDING')
 WITH CHECK (customer_id = auth.uid() AND status IN ('PENDING', 'APPROVED'));

-- Vendors can read reviews for their products
CREATE POLICY "vendors_read_product_reviews" ON public.reviews
 FOR SELECT TO authenticated
 USING (
 vendor_id IN (
 SELECT v.id FROM public.vendors v
 JOIN public.profiles p ON v.profile_id = p.id
 WHERE p.auth_user_id = auth.uid()
 )
 );

-- Vendors can reply to approved reviews for their products
CREATE POLICY "vendors_reply_to_reviews" ON public.reviews
 FOR UPDATE TO authenticated
 USING (
 vendor_id IN (
 SELECT v.id FROM public.vendors v
 JOIN public.profiles p ON v.profile_id = p.id
 WHERE p.auth_user_id = auth.uid()
 )
 )
 WITH CHECK (
 vendor_id IN (
 SELECT v.id FROM public.vendors v
 JOIN public.profiles p ON v.profile_id = p.id
 WHERE p.auth_user_id = auth.uid()
 )
 );


-- ============================================================================
-- TABLE 21: COUPONS
-- Discount coupons
-- ============================================================================

CREATE TABLE public.coupons (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 code TEXT NOT NULL UNIQUE,
 discount_type TEXT NOT NULL CHECK (discount_type IN ('PERCENTAGE', 'FIXED')),
 discount_value DECIMAL(10, 2) NOT NULL CHECK (discount_value > 0),
 minimum_order DECIMAL(12, 2) DEFAULT 0.00 CHECK (minimum_order >= 0),
 maximum_discount DECIMAL(12, 2) CHECK (maximum_discount > 0),
 start_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 end_date TIMESTAMPTZ NOT NULL,
 usage_limit INTEGER CHECK (usage_limit > 0),
 per_customer_limit INTEGER DEFAULT 1 CHECK (per_customer_limit > 0),
 used_count INTEGER NOT NULL DEFAULT 0,
 vendor_id UUID REFERENCES public.vendors(id) ON DELETE CASCADE,
 applicable_products JSONB,
 status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE', 'EXPIRED')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.coupons IS 'Discount coupons, vendor-specific or platform-wide';
COMMENT ON COLUMN public.coupons.vendor_id IS 'Null for platform-wide coupons';
COMMENT ON COLUMN public.coupons.applicable_products IS 'JSON array of product IDs for restriction';

CREATE INDEX idx_coupons_code ON public.coupons(code);
CREATE INDEX idx_coupons_status ON public.coupons(status);
CREATE INDEX idx_coupons_vendor_id ON public.coupons(vendor_id);
CREATE INDEX idx_coupons_dates ON public.coupons(start_date, end_date);

-- Check constraint: end_date must be after start_date
ALTER TABLE public.coupons ADD CONSTRAINT chk_coupons_dates CHECK (end_date > start_date);

-- RLS
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;

CREATE POLICY "super_admin_full_access_coupons" ON public.coupons
 FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Vendors can manage their own coupons
CREATE POLICY "vendors_manage_own_coupons" ON public.coupons
 FOR ALL TO authenticated
 USING (
 vendor_id IN (
 SELECT v.id FROM public.vendors v
 JOIN public.profiles p ON v.profile_id = p.id
 WHERE p.auth_user_id = auth.uid()
 )
 ) WITH CHECK (
 vendor_id IN (
 SELECT v.id FROM public.vendors v
 JOIN public.profiles p ON v.profile_id = p.id
 WHERE p.auth_user_id = auth.uid()
 )
 );

-- Public can read active and valid coupons
CREATE POLICY "public_read_valid_coupons" ON public.coupons
 FOR SELECT TO anon, authenticated
 USING (
 status = 'ACTIVE'
 AND NOW() >= start_date
 AND NOW() <= end_date
 );


-- ============================================================================
-- TABLE 22: COUPON USAGE
-- Tracks coupon usage per user
-- ============================================================================

CREATE TABLE public.coupon_usage (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 coupon_id UUID NOT NULL REFERENCES public.coupons(id) ON DELETE CASCADE,
 user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
 discount_amount DECIMAL(12, 2) NOT NULL,
 used_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 UNIQUE(coupon_id, user_id, order_id)
);

COMMENT ON TABLE public.coupon_usage IS 'Tracks coupon usage per customer';

CREATE INDEX idx_coupon_usage_coupon_id ON public.coupon_usage(coupon_id);
CREATE INDEX idx_coupon_usage_user_id ON public.coupon_usage(user_id);

-- RLS
ALTER TABLE public.coupon_usage ENABLE ROW LEVEL SECURITY;

CREATE POLICY "super_admin_full_access_coupon_usage" ON public.coupon_usage
 FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "users_read_own_coupon_usage" ON public.coupon_usage
 FOR SELECT TO authenticated
 USING (user_id = auth.uid());

CREATE POLICY "vendors_read_coupon_usage" ON public.coupon_usage
 FOR SELECT TO authenticated
 USING (
 coupon_id IN (
 SELECT id FROM public.coupons
 WHERE vendor_id IN (
 SELECT v.id FROM public.vendors v
 JOIN public.profiles p ON v.profile_id = p.id
 WHERE p.auth_user_id = auth.uid()
 )
 )
 );


-- ============================================================================
-- TABLE 23: NOTIFICATIONS
-- User notifications
-- ============================================================================

CREATE TABLE public.notifications (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 title TEXT NOT NULL,
 message TEXT NOT NULL,
 type TEXT NOT NULL DEFAULT 'info' CHECK (type IN (
 'info', 'success', 'warning', 'error', 'order', 'payment', 'review'
 )),
 read BOOLEAN NOT NULL DEFAULT false,
 data JSONB,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.notifications IS 'User notifications';

CREATE INDEX idx_notifications_user_id ON public.notifications(user_id);
CREATE INDEX idx_notifications_read ON public.notifications(read);
CREATE INDEX idx_notifications_created_at ON public.notifications(created_at DESC);

-- RLS
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "super_admin_full_access_notifications" ON public.notifications
 FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "users_manage_own_notifications" ON public.notifications
 FOR ALL TO authenticated
 USING (user_id = auth.uid())
 WITH CHECK (user_id = auth.uid());


-- ============================================================================
-- TABLE 24: BANNERS
-- Homepage/landing page banners
-- ============================================================================

CREATE TABLE public.banners (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 title TEXT NOT NULL,
 description TEXT,
 image_url TEXT NOT NULL,
 cta_text TEXT,
 cta_link TEXT,
 sort_order INTEGER NOT NULL DEFAULT 0,
 is_active BOOLEAN NOT NULL DEFAULT true,
 start_date TIMESTAMPTZ,
 end_date TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.banners IS 'Homepage and landing page banners';

CREATE INDEX idx_banners_is_active ON public.banners(is_active);
CREATE INDEX idx_banners_sort_order ON public.banners(sort_order);
CREATE INDEX idx_banners_dates ON public.banners(start_date, end_date);

-- RLS
ALTER TABLE public.banners ENABLE ROW LEVEL SECURITY;

CREATE POLICY "super_admin_full_access_banners" ON public.banners
 FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "public_read_active_banners" ON public.banners
 FOR SELECT TO anon, authenticated
 USING (
 is_active = true
 AND (start_date IS NULL OR NOW() >= start_date)
 AND (end_date IS NULL OR NOW() <= end_date)
 );


-- ============================================================================
-- TABLE 25: SETTINGS
-- Key-value application settings
-- ============================================================================

CREATE TABLE public.settings (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 key TEXT NOT NULL UNIQUE,
 value JSONB NOT NULL DEFAULT '{}'::jsonb,
 description TEXT,
 updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.settings IS 'Application settings as key-value pairs';

CREATE INDEX idx_settings_key ON public.settings(key);

-- RLS
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "super_admin_full_access_settings" ON public.settings
 FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Authenticated users can read settings
CREATE POLICY "authenticated_read_settings" ON public.settings
 FOR SELECT TO authenticated
 USING (true);


-- ============================================================================
-- TABLE 26: AUDIT LOGS
-- Audit trail for important actions
-- ============================================================================

CREATE TABLE public.audit_logs (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 actor_id UUID,
 action TEXT NOT NULL,
 entity_type TEXT NOT NULL,
 entity_id UUID NOT NULL,
 changes JSONB,
 ip_address TEXT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.audit_logs IS 'Audit trail for tracking changes';

CREATE INDEX idx_audit_logs_actor_id ON public.audit_logs(actor_id);
CREATE INDEX idx_audit_logs_entity ON public.audit_logs(entity_type, entity_id);
CREATE INDEX idx_audit_logs_created_at ON public.audit_logs(created_at DESC);

-- RLS
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "super_admin_full_access_audit_logs" ON public.audit_logs
 FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "system_insert_audit_logs" ON public.audit_logs
 FOR INSERT TO service_role WITH CHECK (true);


-- ============================================================================
-- UPDATED_AT TRIGGERS
-- Apply the update_updated_at_column function to all relevant tables
-- ============================================================================

CREATE OR REPLACE TRIGGER trigger_profiles_updated_at
 BEFORE UPDATE ON public.profiles
 FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE TRIGGER trigger_vendors_updated_at
 BEFORE UPDATE ON public.vendors
 FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE TRIGGER trigger_products_updated_at
 BEFORE UPDATE ON public.products
 FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE TRIGGER trigger_addresses_updated_at
 BEFORE UPDATE ON public.addresses
 FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE TRIGGER trigger_cart_updated_at
 BEFORE UPDATE ON public.cart
 FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE TRIGGER trigger_orders_updated_at
 BEFORE UPDATE ON public.orders
 FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE TRIGGER trigger_reviews_updated_at
 BEFORE UPDATE ON public.reviews
 FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE TRIGGER trigger_banners_updated_at
 BEFORE UPDATE ON public.banners
 FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


-- ============================================================================
-- HELPER FUNCTIONS
-- ============================================================================

-- Function to generate order numbers (e.g., VAAH-2026-000001)
CREATE OR REPLACE FUNCTION public.generate_order_number()
RETURNS TEXT AS $$
DECLARE
 year_part TEXT;
 seq_num BIGINT;
 order_num TEXT;
BEGIN
 year_part := EXTRACT(YEAR FROM NOW())::TEXT;
 seq_num := COALESCE(
 (SELECT CAST(RIGHT(MAX(order_number), 6) AS BIGINT) + 1
 FROM public.orders
 WHERE order_number LIKE 'VAAH-' || year_part || '-%'),
 1
 );
 order_num := 'VAAH-' || year_part || '-' || LPAD(seq_num::TEXT, 6, '0');
 RETURN order_num;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION public.generate_order_number() IS 'Generates sequential order numbers in format VAAH-YYYY-NNNNNN';

-- ============================================================================
-- ADDITIONAL TABLES AND FUNCTIONS
-- ============================================================================

-- Table: coupon_usages — tracks per-customer coupon redemption
CREATE TABLE IF NOT EXISTS public.coupon_usages (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 coupon_id UUID NOT NULL REFERENCES public.coupons(id) ON DELETE CASCADE,
 user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
 discount_amount DECIMAL(10, 2) NOT NULL DEFAULT 0,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_coupon_usages_coupon_user_order
 ON public.coupon_usages(coupon_id, user_id, order_id);

CREATE INDEX IF NOT EXISTS idx_coupon_usages_user_id ON public.coupon_usages(user_id);
CREATE INDEX IF NOT EXISTS idx_coupon_usages_coupon_id ON public.coupon_usages(coupon_id);

ALTER TABLE public.coupon_usages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "super_admin_full_access_coupon_usages" ON public.coupon_usages
 FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "users_read_own_coupon_usages" ON public.coupon_usages
 FOR SELECT TO authenticated
 USING (user_id IN (SELECT id FROM public.profiles WHERE auth_user_id = auth.uid()));

-- Stock RPC functions (addresses table already created earlier — do not recreate)
CREATE OR REPLACE FUNCTION public.decrement_product_stock(p_product_id UUID, p_qty INTEGER)
RETURNS VOID AS $$
BEGIN
 UPDATE public.products
 SET stock = GREATEST(stock - p_qty, 0)
 WHERE id = p_product_id;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION public.decrement_variant_stock(p_variant_id UUID, p_qty INTEGER)
RETURNS VOID AS $$
BEGIN
 UPDATE public.product_variants
 SET stock = GREATEST(stock - p_qty, 0)
 WHERE id = p_variant_id;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION public.increment_product_stock(p_product_id UUID, p_qty INTEGER)
RETURNS VOID AS $$
BEGIN
 UPDATE public.products
 SET stock = stock + p_qty
 WHERE id = p_product_id;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION public.increment_variant_stock(p_variant_id UUID, p_qty INTEGER)
RETURNS VOID AS $$
BEGIN
 UPDATE public.product_variants
 SET stock = stock + p_qty
 WHERE id = p_variant_id;
END;
$$ LANGUAGE plpgsql;

-- Trigger function to auto-update updated_at
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
 NEW.updated_at = NOW();
 RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Attach updated_at triggers
DROP TRIGGER IF EXISTS update_profiles_updated_at ON public.profiles;
CREATE TRIGGER update_profiles_updated_at BEFORE UPDATE ON public.profiles
 FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS update_addresses_updated_at ON public.addresses;
CREATE TRIGGER update_addresses_updated_at BEFORE UPDATE ON public.addresses
 FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- MIGRATION COMPLETE
-- ============================================================================

-- This migration creates 26 tables for a complete multi-vendor marketplace.
--
-- ROLES SUMMARY:
-- - super_admin: Full access to all tables
-- - vendor: Can manage own store, products, orders containing their items, payouts
-- - customer: Can browse products, manage cart, place orders, write reviews
-- - anonymous: Can browse approved products, vendors, reviews, banners
--
-- SECURITY NOTES:
-- - No payment card information is stored
-- - Payment gateway responses are stored in JSONB (no sensitive data)
-- - All tables have RLS enabled with appropriate policies
-- - Users authenticate via Supabase Auth (auth.users)
--
-- NEXT STEPS:
-- - Run this in Supabase SQL Editor
-- - Create seed data for categories and settings
-- - Configure Supabase Auth email templates
-- - Set up storage buckets for product images and documents
