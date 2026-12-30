import { lazy, Suspense } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import MainLayout from '../components/layout/MainLayout'
import LoadingSpinner from '../components/common/LoadingSpinner'
import ProtectedRoute from './ProtectedRoute'
import Home from '../pages/Home'

const AdminLayout = lazy(() => import('../components/layout/AdminLayout'))
const VendorLayout = lazy(() => import('../components/layout/VendorLayout'))

const About = lazy(() => import('../pages/About'))
const Shop = lazy(() => import('../pages/Shop'))
const Categories = lazy(() => import('../pages/Categories'))
const BecomeSeller = lazy(() => import('../pages/BecomeSeller'))
const Contact = lazy(() => import('../pages/Contact'))
const NotFound = lazy(() => import('../pages/NotFound'))
const ProductDetail = lazy(() => import('../pages/ProductDetail'))
const Cart = lazy(() => import('../pages/Cart'))
const Wishlist = lazy(() => import('../pages/Wishlist'))
const Checkout = lazy(() => import('../pages/Checkout'))
const Addresses = lazy(() => import('../pages/Addresses'))
const Profile = lazy(() => import('../pages/Profile'))
const Notifications = lazy(() => import('../pages/Notifications'))
const Orders = lazy(() => import('../pages/Orders').then((m) => ({ default: m.Orders })))
const OrderTracking = lazy(() => import('../pages/Orders').then((m) => ({ default: m.OrderTracking })))

const Login = lazy(() => import('../pages/Auth').then((m) => ({ default: m.Login })))
const Register = lazy(() => import('../pages/Auth').then((m) => ({ default: m.Register })))
const ForgotPassword = lazy(() => import('../pages/Auth').then((m) => ({ default: m.ForgotPassword })))
const ResetPassword = lazy(() => import('../pages/Auth').then((m) => ({ default: m.ResetPassword })))
const VerifyEmail = lazy(() => import('../pages/Auth').then((m) => ({ default: m.VerifyEmail })))

const SellerLogin = lazy(() => import('../pages/Seller').then((m) => ({ default: m.SellerLogin })))
const SellerRegister = lazy(() => import('../pages/Seller').then((m) => ({ default: m.SellerRegister })))
const SellerBusinessDetails = lazy(() => import('../pages/Seller').then((m) => ({ default: m.SellerBusinessDetails })))
const SellerKYC = lazy(() => import('../pages/Seller').then((m) => ({ default: m.SellerKYC })))
const SellerApprovalStatus = lazy(() => import('../pages/Seller').then((m) => ({ default: m.SellerApprovalStatus })))

const AdminLogin = lazy(() => import('../pages/Admin/AdminLogin'))
const AdminForgotPassword = lazy(() => import('../pages/Admin/AdminForgotPassword'))
const Overview = lazy(() => import('../pages/Admin/Overview'))
const Vendors = lazy(() => import('../pages/Admin/Vendors'))
const VendorDetail = lazy(() => import('../pages/Admin/VendorDetail'))
const VendorApplications = lazy(() => import('../pages/Admin/VendorApplications'))
const VendorApplicationDetail = lazy(() => import('../pages/Admin/VendorApplicationDetail'))
const Products = lazy(() => import('../pages/Admin/Products'))
const ProductReview = lazy(() => import('../pages/Admin/ProductReview'))
const AdminCategories = lazy(() => import('../pages/Admin/Categories'))
const AdminOrders = lazy(() => import('../pages/Admin/Orders'))
const OrderDetail = lazy(() => import('../pages/Admin/OrderDetail'))
const AdminInventory = lazy(() => import('../pages/Admin/Inventory'))
const Commissions = lazy(() => import('../pages/Admin/Commissions'))
const Withdrawals = lazy(() => import('../pages/Admin/Withdrawals'))
const Customers = lazy(() => import('../pages/Admin/Customers'))
const CustomerDetail = lazy(() => import('../pages/Admin/CustomerDetail'))
const Analytics = lazy(() => import('../pages/Admin/Analytics'))
const Reviews = lazy(() => import('../pages/Admin/Reviews'))
const Coupons = lazy(() => import('../pages/Admin/Coupons'))
const BannersAdmin = lazy(() => import('../pages/Admin/BannersAdmin'))
const Content = lazy(() => import('../pages/Admin/Content'))
const AdminNotifications = lazy(() => import('../pages/Admin/AdminNotifications'))
const Reports = lazy(() => import('../pages/Admin/Reports'))
const Settings = lazy(() => import('../pages/Admin/Settings'))

const VendorDashboard = lazy(() => import('../pages/Vendor/Dashboard'))
const VendorProducts = lazy(() => import('../pages/Vendor/Products'))
const AddProduct = lazy(() => import('../pages/Vendor/AddProduct'))
const VendorInventory = lazy(() => import('../pages/Vendor/Inventory'))
const VendorOrders = lazy(() => import('../pages/Vendor/Orders'))
const VendorNotifications = lazy(() => import('../pages/Vendor/Notifications'))
const VendorStore = lazy(() => import('../pages/Vendor/placeholders').then((m) => ({ default: m.Store })))
const VendorOrderDetail = lazy(() => import('../pages/Vendor/Orders'))
const VendorCustomers = lazy(() => import('../pages/Vendor/placeholders').then((m) => ({ default: m.Customers })))
const VendorReviews = lazy(() => import('../pages/Vendor/placeholders').then((m) => ({ default: m.Reviews })))
const VendorCoupons = lazy(() => import('../pages/Vendor/placeholders').then((m) => ({ default: m.Coupons })))
const VendorAnalytics = lazy(() => import('../pages/Vendor/placeholders').then((m) => ({ default: m.Analytics })))
const VendorEarnings = lazy(() => import('../pages/Vendor/placeholders').then((m) => ({ default: m.Earnings })))
const VendorPayouts = lazy(() => import('../pages/Vendor/placeholders').then((m) => ({ default: m.Payouts })))
const VendorSettings = lazy(() => import('../pages/Vendor/placeholders').then((m) => ({ default: m.Settings })))

function AppRoutes() {
  return (
    <Suspense fallback={<LoadingSpinner className="min-h-screen" label="Loading page" />}>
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
    </Suspense>
  )
}

export default AppRoutes
