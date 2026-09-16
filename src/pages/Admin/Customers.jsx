import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import {
 getCustomers,
 getCustomerById,
 updateCustomerStatus,
} from '../../services/adminService'
import {
 Button,
 Card,
 Input,
 Select,
} from '../../components/ui'
import { AdminTable, StatusBadge, ConfirmModal } from '../../components/common'

function AdminCustomers() {
 const { user } = useAuth()
 const [customers, setCustomers] = useState([])
 const [loading, setLoading] = useState(true)
 const [search, setSearch] = useState('')

 useEffect(() => {
 if (!user) return
 getCustomers({ search })
 .then((data) => {
 setCustomers(data.items || [])
 setLoading(false)
 })
 .catch(() => setLoading(false))
 }, [user, search])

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
 <Input
 placeholder="Search by name or email…"
 value={search}
 onChange={(e) => setSearch(e.target.value)}
 className="w-64"
 />
 </Card>

 <AdminTable
 rows={customers.map((c) => ({
 id: c.id,
 name: c.full_name,
 email: c.email || '—',
 phone: c.phone || '—',
 status: c.status || 'ACTIVE',
 joined: c.created_at ? new Date(c.created_at).toLocaleDateString('en-IN') : '—',
 }))}
 columns={[
 { key: 'name', label: 'Name', render: (r) => (
 <Link to={`/admin/customers/${r.id}`} className="font-medium text-primary hover:underline">
 {r.name || '—'}
 </Link>
 ) },
 { key: 'email', label: 'Email' },
 { key: 'phone', label: 'Phone' },
 { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
 { key: 'joined', label: 'Joined' },
 ]}
 />
 </div>
 )
}

export default AdminCustomers
