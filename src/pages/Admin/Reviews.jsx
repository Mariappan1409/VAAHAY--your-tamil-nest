import { useState, useEffect } from 'react'
import { useAuth } from '../../context/AuthContext'
import {
 getAdminReviews,
 moderateReview,
} from '../../services/adminService'
import {
 Card,
 Select,
} from '../../components/ui'
import { AdminTable, ConfirmModal } from '../../components/common'

function AdminReviews() {
 const { user } = useAuth()
 const [reviews, setReviews] = useState([])
 const [loading, setLoading] = useState(true)
 const [statusFilter, setStatusFilter] = useState('')
 const [confirmModal, setConfirmModal] = useState(null)

 useEffect(() => {
 if (!user) return
 getAdminReviews({ status: statusFilter })
 .then((data) => {
 setReviews(data.items || [])
 setLoading(false)
 })
 .catch(() => setLoading(false))
 }, [user, statusFilter])

 async function handleModerate() {
 if (!confirmModal) return
 try {
 await moderateReview(confirmModal.id, confirmModal.action)
 setReviews((prev) =>
 prev.map((r) =>
 r.id === confirmModal.id ? { ...r, status: confirmModal.action } : r,
 ),
 )
 setConfirmModal(null)
 } catch (err) {
 alert('Failed: ' + err.message)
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
 <Select
 value={statusFilter}
 onChange={(e) => setStatusFilter(e.target.value)}
 options={[
 { value: '', label: 'All statuses' },
 { value: 'PENDING', label: 'Pending' },
 { value: 'APPROVED', label: 'Approved' },
 { value: 'REJECTED', label: 'Rejected' },
 { value: 'FLAGGED', label: 'Flagged' },
 ]}
 />
 </Card>

 <AdminTable
 rows={reviews.map((r) => ({
 id: r.id,
 product: r.products?.name || '—',
 customer: r.profiles?.full_name || '—',
 rating: r.rating,
 comment: r.comment?.slice(0, 60),
 status: r.status,
 date: new Date(r.created_at).toLocaleDateString('en-IN'),
 }))}
 columns={[
 { key: 'product', label: 'Product' },
 { key: 'customer', label: 'Customer' },
 { key: 'rating', label: 'Rating' },
 { key: 'comment', label: 'Comment' },
 { key: 'status', label: 'Status', render: (r) => (
 <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
 r.status === 'APPROVED' ? 'bg-success/10 text-success' :
 r.status === 'FLAGGED' ? 'bg-accent/10 text-accent' :
 'bg-error/10 text-error'
 }`}>{r.status}</span>
 ) },
 {
 key: 'action',
 label: 'Moderate',
 render: (r) => (
 <select
 value={r.status}
 onChange={(e) => setConfirmModal({ id: r.id, action: e.target.value })}
 className="rounded-lg border border-secondary/70 bg-white px-2 py-1 text-xs"
 onClick={(e) => e.stopPropagation()}
 >
 <option value="PENDING">Pending</option>
 <option value="APPROVED">Approve</option>
 <option value="REJECTED">Reject</option>
 <option value="FLAGGED">Flag</option>
 </select>
 ),
 },
 ]}
 />

 {confirmModal && (
 <ConfirmModal
 open={Boolean(confirmModal)}
 title="Moderate review"
 message={`Set review to "${confirmModal.action}"?`}
 confirmLabel="Update"
 onConfirm={handleModerate}
 onClose={() => setConfirmModal(null)}
 />
 )}
 </div>
 )
}

export default AdminReviews
