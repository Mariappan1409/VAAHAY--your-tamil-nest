import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import {
 getVendors,
 updateVendorStatus,
} from '../../services/adminService'
import {
 Button,
 Card,
 Input,
} from '../../components/ui'
import { AdminTable, StatusBadge, ConfirmModal } from '../../components/common'

const STATUS_OPTIONS = [
 { value: '', label: 'All statuses' },
 { value: 'PENDING', label: 'Pending' },
 { value: 'APPROVED', label: 'Approved' },
 { value: 'REJECTED', label: 'Rejected' },
 { value: 'SUSPENDED', label: 'Suspended' },
 { value: 'BLOCKED', label: 'Blocked' },
]

function AdminVendors() {
 const { user } = useAuth()
 const [vendors, setVendors] = useState([])
 const [loading, setLoading] = useState(true)
 const [search, setSearch] = useState('')
 const [statusFilter, setStatusFilter] = useState('')
 const [confirmModal, setConfirmModal] = useState(null) // { vendor, newStatus }
 const [actionLoading, setActionLoading] = useState(false)

 useEffect(() => {
 if (!user) return
 getVendors({ search, status: statusFilter })
 .then((data) => {
 setVendors(data.items || [])
 setLoading(false)
 })
 .catch(() => setLoading(false))
 }, [user, search, statusFilter])

 async function handleStatusChange() {
 if (!confirmModal) return
 setActionLoading(true)
 try {
 await updateVendorStatus(confirmModal.id, confirmModal.newStatus)
 setVendors((prev) =>
 prev.map((v) =>
 v.id === confirmModal.id ? { ...v, status: confirmModal.newStatus } : v,
 ),
 )
 setConfirmModal(null)
 } catch (err) {
 alert('Failed: ' + err.message)
 } finally {
 setActionLoading(false)
 }
 }

 if (loading) {
 return (
 <div className="flex items-center justify-center py-20">
 <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
 </div>
 )
 }

 return (
 <div className="space-y-4">
 <Card className="p-4" hover={false}>
 <div className="flex flex-wrap gap-3">
 <Input
 placeholder="Search vendors…"
 value={search}
 onChange={(e) => setSearch(e.target.value)}
 className="w-64"
 />
 <select
 value={statusFilter}
 onChange={(e) => setStatusFilter(e.target.value)}
 className="rounded-lg border border-secondary/70 bg-white px-3 py-2 text-sm"
 >
 {STATUS_OPTIONS.map((s) => (
 <option key={s.value} value={s.value}>{s.label}</option>
 ))}
 </select>
 <Button to="/admin/vendor-applications" variant="outline">
 Applications
 </Button>
 </div>
 </Card>

 <AdminTable
 rows={vendors}
 columns={[
 { key: 'store_name', label: 'Store', render: (r) => (
 <Link to={`/admin/vendors/${r.id}`} className="font-medium text-primary hover:underline">
 {r.store_name}
 </Link>
 ) },
 { key: 'business_type', label: 'Category' },
 { key: 'city', label: 'City' },
 { key: 'state', label: 'State' },
 { key: 'commission_rate', label: 'Commission', render: (r) => `${r.commission_rate}%` },
 { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
 {
 key: 'action',
 label: 'Action',
 render: (r) => (
 <select
 value={r.status}
 onChange={(e) => setConfirmModal({ id: r.id, storeName: r.store_name, newStatus: e.target.value })}
 className="rounded-lg border border-secondary/70 bg-white px-2 py-1 text-xs"
 onClick={(e) => e.stopPropagation()}
 >
 <option value="APPROVED">Approve</option>
 <option value="REJECTED">Reject</option>
 <option value="SUSPENDED">Suspend</option>
 <option value="BLOCKED">Block</option>
 </select>
 ),
 },
 ]}
 />

 {confirmModal && (
 <ConfirmModal
 open={Boolean(confirmModal)}
 title={`Change vendor status`}
 message={`Set "${confirmModal.storeName}" to "${confirmModal.newStatus}"?`}
 confirmLabel="Update"
 loading={actionLoading}
 onConfirm={handleStatusChange}
 onClose={() => setConfirmModal(null)}
 />
 )}
 </div>
 )
}

export default AdminVendors
