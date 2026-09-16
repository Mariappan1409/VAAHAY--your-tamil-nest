import { useState, useEffect } from 'react'
import { useAuth } from '../../context/AuthContext'
import { getCommissions } from '../../services/adminService'
import { Card } from '../../components/ui'
import { AdminTable } from '../../components/common'

function AdminCommissions() {
 const { user } = useAuth()
 const [commissions, setCommissions] = useState([])
 const [loading, setLoading] = useState(true)

 useEffect(() => {
 if (!user) return
 getCommissions()
 .then((data) => {
 setCommissions(data.items || [])
 setLoading(false)
 })
 .catch(() => setLoading(false))
 }, [user])

 if (loading) {
 return (
 <div className="flex items-center justify-center py-20">
 <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
 </div>
 )
 }

 return (
 <AdminTable
 rows={commissions.map((c) => ({
 id: c.id,
 order: c.order_id?.slice(0, 8),
 vendor: c.vendors?.store_name || '—',
 gross: c.gross_amount,
 rate: c.commission_rate,
 commission: c.commission_amount,
 vendorEarning: c.vendor_amount,
 date: new Date(c.created_at).toLocaleDateString('en-IN'),
 }))}
 columns={[
 { key: 'order', label: 'Order #' },
 { key: 'vendor', label: 'Vendor' },
 { key: 'gross', label: 'Gross (₹)', render: (r) => `₹${Number(r.gross).toLocaleString('en-IN')}` },
 { key: 'rate', label: 'Rate', render: (r) => `${r.rate}%` },
 { key: 'commission', label: 'Commission (₹)', render: (r) => `₹${Number(r.commission).toLocaleString('en-IN')}` },
 { key: 'vendorEarning', label: 'Vendor ₹', render: (r) => `₹${Number(r.vendorEarning).toLocaleString('en-IN')}` },
 { key: 'date', label: 'Date' },
 ]}
 />
 )
}

export default AdminCommissions
