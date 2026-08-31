import VendorComingSoon from './VendorComingSoon'

export function Store() {
  return (
    <VendorComingSoon
      title="Store profile"
      description="Manage store name, logo, banner, business details, GST, and social links."
      stage="2"
    />
  )
}

export function Products() {
  return (
    <VendorComingSoon
      title="Product management"
      description="Add, edit, duplicate, draft, and publish products with image gallery and variants."
      stage="3"
    />
  )
}

export function Inventory() {
  return (
    <VendorComingSoon
      title="Inventory"
      description="Track available, reserved, and low-stock levels with safe stock reservations."
      stage="4"
    />
  )
}

export function Orders() {
  return (
    <VendorComingSoon
      title="Orders"
      description="View and fulfil orders that contain your products only — controlled status workflow."
      stage="5"
    />
  )
}

export function OrderDetail() {
  return (
    <VendorComingSoon
      title="Order details"
      description="Customer shipping, line items, earnings, commission snapshot, and timeline."
      stage="5"
    />
  )
}

export function Customers() {
  return (
    <VendorComingSoon
      title="Customers"
      description="Customers related to your orders — name, country, spend with your store."
      stage="7"
    />
  )
}

export function Reviews() {
  return (
    <VendorComingSoon
      title="Reviews"
      description="See product reviews and reply. Ratings cannot be changed by vendors."
      stage="7"
    />
  )
}

export function Coupons() {
  return (
    <VendorComingSoon
      title="Coupons"
      description="Create vendor coupons that apply only to your eligible products."
      stage="7"
    />
  )
}

export function Analytics() {
  return (
    <VendorComingSoon
      title="Analytics"
      description="Revenue, units sold, best products, category sales, and date-range reports."
      stage="8"
    />
  )
}

export function Earnings() {
  return (
    <VendorComingSoon
      title="Earnings"
      description="Gross sales, commission, refunds, ledger credits/debits, and net earnings."
      stage="6"
    />
  )
}

export function Payouts() {
  return (
    <VendorComingSoon
      title="Payouts"
      description="Request payouts when eligible. Balance validation and locking happen server-side."
      stage="6"
    />
  )
}

export function Notifications() {
  return (
    <VendorComingSoon
      title="Notifications"
      description="Orders, stock alerts, product approvals, payouts, and new reviews."
      stage="7"
    />
  )
}

export function Settings() {
  return (
    <VendorComingSoon
      title="Settings"
      description="Store, shipping, returns, payout bank details, notifications, and password."
      stage="2"
    />
  )
}
