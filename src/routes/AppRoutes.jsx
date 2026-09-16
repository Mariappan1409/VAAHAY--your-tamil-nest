import { Routes, Route, Navigate } from 'react-router-dom'
import { AdminLayout, MainLayout, VendorLayout } from '../components/layout'
import ProtectedRoute from './ProtectedRoute'

import Home from '../pages/Home'
import About from '../pages/About'
import Shop from '../pages/Shop'
import Categories from '../pages/Categories'
import BecomeSeller from '../pages/BecomeSeller'
import Contact from '../pages/Contact'
import NotFound from '../pages/NotFound'
import ProductDetail from '../pages/ProductDetail'
import Cart from '../pages/Cart'
import Wishlist from '../pages/Wishlist'
import Checkout from '../pages/Checkout'
import Addresses from '../pages/Addresses'
import Profile from '../pages/Profile'
import Notifications from '../pages/Notifications'
import { Orders, OrderTracking } from '../pages/Orders'

import {
  Login,
  Register,
  ForgotPassword,
  ResetPassword,
  VerifyEmail,
} from '../pages/Auth'
import {
  SellerLogin,
  SellerRegister,
  SellerBusinessDetails,
  SellerKYC,
  SellerApprovalStatus,
} from '../pages/Seller'
import {
  AdminLogin,
  AdminForgotPassword,
  Overview,
  Vendors,
  VendorDetail,
  VendorApplications,
  VendorApplicationDetail,
  Products,
  ProductReview,
  Categories as AdminCategories,
  Orders as AdminOrders,
  OrderDetail,
  Inventory as AdminInventory,
  Commissions,
  Withdrawals,
  Customers,
  CustomerDetail,
  Analytics,
  Reviews,
  Coupons,
  BannersAdmin,
  Content,
  AdminNotifications,
  Reports,
  Settings,
} from '../pages/Admin'
import {
  Dashboard as VendorDashboard,
  Store as VendorStore,
  Products as VendorProducts,
  AddProduct,
  Inventory as VendorInventory,
  Orders as VendorOrders,
  OrderDetail as VendorOrderDetail,
  Customers as VendorCustomers,
  Reviews as VendorReviews,
  Coupons as VendorCoupons,
  Analytics as VendorAnalytics,
  Earnings as VendorEarnings,
  Payouts as VendorPayouts,
  Notifications as VendorNotifications,
  Settings as VendorSettings,
} from '../pages/Vendor'

function AppRoutes() {
  return (
    <Routes>
      {/* Customer storefront */}
      <Route path="/" element={<MainLayout />}>
        <Route index element={<Home />} />
        <Route path="about" element={<About />} />
        <Route path="shop" element={<Shop />} />
        <Route path="shop/:id" element={<ProductDetail />} />
        <Route path="categories" element={<Categories />} />
        <Route path="become-seller" element={<BecomeSeller />} />
        <Route path="contact" element={<Contact />} />
        <Route path="cart" element={<Cart />} />
        <Route path="wishlist" element={<Wishlist />} />

        <Route path="login" element={<Login />} />
        <Route path="register" element={<Register />} />
        <Route path="forgot-password" element={<ForgotPassword />} />
        <Route path="reset-password" element={<ResetPassword />} />
        <Route path="verify-email" element={<VerifyEmail />} />

        <Route path="seller/login" element={<SellerLogin />} />
        <Route path="seller/register" element={<SellerRegister />} />
        <Route path="seller/business-details" element={<SellerBusinessDetails />} />
        <Route path="seller/kyc" element={<SellerKYC />} />
        <Route
          path="seller/status"
          element={
            <ProtectedRoute roles={['vendor']}>
              <SellerApprovalStatus />
            </ProtectedRoute>
          }
        />

        <Route
          path="checkout"
          element={
            <ProtectedRoute roles={['customer']}>
              <Checkout />
            </ProtectedRoute>
          }
        />
        <Route
          path="addresses"
          element={
            <ProtectedRoute roles={['customer']}>
              <Addresses />
            </ProtectedRoute>
          }
        />
        <Route
          path="orders"
          element={
            <ProtectedRoute roles={['customer']}>
              <Orders />
            </ProtectedRoute>
          }
        />
        <Route
          path="orders/:orderId"
          element={
            <ProtectedRoute roles={['customer']}>
              <OrderTracking />
            </ProtectedRoute>
          }
        />
        <Route
          path="profile"
          element={
            <ProtectedRoute roles={['customer', 'vendor', 'super_admin']}>
              <Profile />
            </ProtectedRoute>
          }
        />
        <Route
          path="notifications"
          element={
            <ProtectedRoute roles={['customer']}>
              <Notifications />
            </ProtectedRoute>
          }
        />

        <Route path="*" element={<NotFound />} />
      </Route>

      {/* Admin auth (storefront chrome) */}
      <Route path="/admin/login" element={<MainLayout />}>
        <Route index element={<AdminLogin />} />
      </Route>
      <Route path="/admin/forgot-password" element={<MainLayout />}>
        <Route index element={<AdminForgotPassword />} />
      </Route>

      {/* Super Admin dashboard shell */}
      <Route
        path="/admin"
        element={
          <ProtectedRoute roles={['super_admin']}>
            <AdminLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Overview />} />
        <Route path="dashboard" element={<Navigate to="/admin" replace />} />
        <Route path="vendors" element={<Vendors />} />
        <Route path="vendors/:vendorId" element={<VendorDetail />} />
        <Route path="vendor-applications" element={<VendorApplications />} />
        <Route
          path="vendor-applications/:applicationId"
          element={<VendorApplicationDetail />}
        />
        <Route path="products" element={<Products />} />
        <Route path="products/:productId" element={<ProductReview />} />
        <Route path="inventory" element={<AdminInventory />} />
        <Route path="categories" element={<AdminCategories />} />
        <Route path="orders" element={<AdminOrders />} />
        <Route path="orders/:orderId" element={<OrderDetail />} />
        <Route path="commissions" element={<Commissions />} />
        <Route path="withdrawals" element={<Withdrawals />} />
        <Route path="customers" element={<Customers />} />
        <Route path="customers/:customerId" element={<CustomerDetail />} />
        <Route path="analytics" element={<Analytics />} />
        <Route path="reviews" element={<Reviews />} />
        <Route path="coupons" element={<Coupons />} />
        <Route path="banners" element={<BannersAdmin />} />
        <Route path="content" element={<Content />} />
        <Route path="notifications" element={<AdminNotifications />} />
        <Route path="reports" element={<Reports />} />
        <Route path="settings" element={<Settings />} />
      </Route>

      {/* Vendor (seller) panel — NOT Super Admin */}
      <Route
        path="/vendor"
        element={
          <ProtectedRoute roles={['vendor']} requireSellerApproved>
            <VendorLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<VendorDashboard />} />
        <Route path="dashboard" element={<Navigate to="/vendor" replace />} />
        <Route path="store" element={<VendorStore />} />
        <Route path="products" element={<VendorProducts />} />
 <Route path="products/add" element={<AddProduct />} />
 <Route path="products/edit/:id" element={<AddProduct />} />
        <Route path="inventory" element={<VendorInventory />} />
        <Route path="orders" element={<VendorOrders />} />
        <Route path="orders/:orderId" element={<VendorOrderDetail />} />
        <Route path="customers" element={<VendorCustomers />} />
        <Route path="reviews" element={<VendorReviews />} />
        <Route path="coupons" element={<VendorCoupons />} />
        <Route path="analytics" element={<VendorAnalytics />} />
        <Route path="earnings" element={<VendorEarnings />} />
        <Route path="payouts" element={<VendorPayouts />} />
        <Route path="notifications" element={<VendorNotifications />} />
        <Route path="settings" element={<VendorSettings />} />
      </Route>
    </Routes>
  )
}

export default AppRoutes
