import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { getAdminDashboard } from '../../services/adminService'
import {
 Button,
 Card,
} from '../../components/ui'
import {
 SimpleChart,
 StatCard,
} from '../../components/common'

const chartTabs = [
 { id: '7d', label: '7 Days' },
 { id: '30d', label: '30 Days' },
 { id: '3m', label: '3 Months' },
 { id: '6m', label: '6 Months' },
 { id: '1y', label: '1 Year' },
]

function Overview() {
 const { user } = useAuth()
 const [dashboard, setDashboard] = useState(null)
 const [loading, setLoading] = useState(true)
 const [range, setRange] = useState('30d')

 useEffect(() => {
 if (!user) return
 getAdminDashboard(range)
 .then((data) => {
 setDashboard(data)
 setLoading(false)
 })
 .catch(() => setLoading(false))
 }, [user, range])

 if (loading) {
 return (
 <div className="flex items-center justify-center py-20">
 <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
 </div>
 )
 }

 if (!dashboard) {
 return <p className="py-20 text-center text-text-secondary">Failed to load dashboard.</p>
 }

 const kpis = [
 { id: 'sales', label: 'Total Sales', value: `₹${dashboard.totalSales?.toLocaleString('en-IN') || 0}` },
 { id: 'commission', label: 'Commission', value: `₹${dashboard.totalCommission?.toLocaleString('en-IN') || 0}` },
 { id: 'orders', label: 'Total Orders', value: dashboard.totalOrders || 0 },
 { id: 'vendors', label: 'Active Vendors', value: dashboard.activeVendors || 0 },
 { id: 'customers', label: 'Customers', value: dashboard.totalCustomers || 0 },
 { id: 'pending', label: 'Pending Vendors', value: dashboard.pendingVendors || 0 },
 ]

 return (
 <div className="space-y-6">
 <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
 {kpis.map((kpi) => (
 <StatCard
 key={kpi.id}
 label={kpi.label}
 value={kpi.value}
 />
 ))}
 </div>

 <Card className="p-4 sm:p-5" hover={false}>
 <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
 <div>
 <h2 className="font-heading text-2xl">Sales analytics</h2>
 <p className="text-sm text-text-secondary">
 Marketplace sales and orders over time
 </p>
 </div>
 <div className="flex flex-wrap gap-1.5">
 {chartTabs.map((tab) => (
 <button
 key={tab.id}
 type="button"
 onClick={() => setRange(tab.id)}
 className={`min-h-9 rounded-lg px-3 text-xs font-medium ${
 range === tab.id
 ? 'bg-primary text-white'
 : 'bg-background text-text-secondary hover:text-primary'
 }`}
 >
 {tab.label}
 </button>
 ))}
 </div>
 </div>
 <SimpleChart
 data={dashboard.salesSeries || []}
 series={[
 { key: 'gross', label: 'Gross Sales', color: '#2F5D50' },
 { key: 'orders', label: 'Orders', color: '#B68C3A' },
 ]}
 />
 </Card>

 <div className="grid gap-4 xl:grid-cols-2">
 <Card className="p-4 sm:p-5" hover={false}>
 <div className="mb-3 flex items-center justify-between gap-2">
 <h2 className="font-heading text-2xl">Recent orders</h2>
 <Button to="/admin/orders" variant="outline" size="sm">
 View all
 </Button>
 </div>
 {dashboard.recentOrders?.length === 0 && (
 <p className="py-8 text-center text-sm text-text-secondary">No orders yet.</p>
 )}
 <div className="space-y-3">
 {(dashboard.recentOrders || []).slice(0, 5).map((order) => (
 <Link
 key={order.id}
 to={`/admin/orders/${order.id}`}
 className="flex items-center justify-between rounded-lg border border-secondary/40 p-3 hover:border-primary"
 >
 <div>
 <p className="font-mono text-sm font-medium">{order.order_number || order.id?.slice(0, 8)}</p>
 <p className="text-xs text-text-secondary">
 {new Date(order.created_at).toLocaleDateString('en-IN')}
 </p>
 </div>
 <div className="flex items-center gap-3">
 <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
 order.status === 'DELIVERED' ? 'bg-success/10 text-success' :
 order.status === 'CANCELLED' || order.status === 'REFUNDED' ? 'bg-error/10 text-error' :
 'bg-accent/10 text-accent'
 }`}>
 {order.status}
 </span>
 <span className="text-sm font-medium">₹{Number(order.total).toLocaleString('en-IN')}</span>
 </div>
 </Link>
 ))}
 </div>
 </Card>

 <Card className="p-4 sm:p-5" hover={false}>
 <div className="mb-3 flex items-center justify-between gap-2">
 <h2 className="font-heading text-2xl">Pending tasks</h2>
 </div>
 <div className="space-y-3">
 <Link to="/admin/vendor-applications" className="flex items-center justify-between rounded-lg border border-secondary/40 p-3 hover:border-primary">
 <div>
 <p className="font-medium">Vendor Applications</p>
 <p className="text-xs text-text-secondary">Review and approve new sellers</p>
 </div>
 <span className="rounded-full bg-accent/10 px-2 py-0.5 text-xs font-medium text-accent">
 {dashboard.pendingVendors || 0}
 </span>
 </Link>
 <Link to="/admin/products" className="flex items-center justify-between rounded-lg border border-secondary/40 p-3 hover:border-primary">
 <div>
 <p className="font-medium">Pending Products</p>
 <p className="text-xs text-text-secondary">Products awaiting review</p>
 </div>
 <span className="rounded-full bg-accent/10 px-2 py-0.5 text-xs font-medium text-accent">
 {dashboard.pendingProducts || 0}
 </span>
 </Link>
 <Link to="/admin/commissions" className="flex items-center justify-between rounded-lg border border-secondary/40 p-3 hover:border-primary">
 <div>
 <p className="font-medium">Pending Payouts</p>
 <p className="text-xs text-text-secondary">Vendor earnings awaiting payout</p>
 </div>
 <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
 ₹{(dashboard.totalPendingPayouts || 0).toLocaleString('en-IN')}
 </span>
 </Link>
 </div>
 </Card>
 </div>
 </div>
 )
}

export default Overview
