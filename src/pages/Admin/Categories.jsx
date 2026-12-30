import { useState, useEffect } from 'react'
import { useAuth } from '../../context/AuthContext'
import {
 getAdminCategories,
 createCategory,
 updateCategory,
 deleteCategory,
} from '../../services/adminService'
import {
 Button,
 Card,
 Input,
} from '../../components/ui'
import { AdminTable, ConfirmModal } from '../../components/common'

function AdminCategories() {
 const { user } = useAuth()
 const [categories, setCategories] = useState([])
 const [loading, setLoading] = useState(true)
 const [editing, setEditing] = useState(null)
 const [isNew, setIsNew] = useState(false)
 const [confirmDelete, setConfirmDelete] = useState(null)
 const [formData, setFormData] = useState({ name: '', slug: '', description: '', sort_order: 0 })
 const [saving, setSaving] = useState(false)

 useEffect(() => {
 if (!user) return
 getAdminCategories()
 .then((data) => {
 setCategories(data || [])
 setLoading(false)
 })
 .catch(() => setLoading(false))
 }, [user])

 function startNew() {
 setEditing({ id: null, name: '', slug: '', description: '', sort_order: categories.length })
 setIsNew(true)
 setFormData({ name: '', slug: '', description: '', sort_order: categories.length })
 }

 function startEdit(cat) {
 setEditing(cat)
 setIsNew(false)
 setFormData({ name: cat.name, slug: cat.slug || '', description: cat.description || '', sort_order: cat.sort_order || 0 })
 }

 async function handleSave(e) {
 e.preventDefault()
 setSaving(true)
 try {
 if (isNew) {
 const created = await createCategory(formData)
 setCategories((prev) => [...prev, created])
 } else {
 const updated = await updateCategory(editing.id, formData)
 setCategories((prev) => prev.map((c) => (c.id === editing.id ? updated : c)))
 }
 setEditing(null)
 } catch (err) {
 alert('Save failed: ' + err.message)
 } finally {
 setSaving(false)
 }
 }

 async function handleDelete() {
 if (!confirmDelete) return
 try {
 await deleteCategory(confirmDelete.id)
 setCategories((prev) => prev.filter((c) => c.id !== confirmDelete.id))
 setConfirmDelete(null)
 } catch (err) {
 alert('Delete failed: ' + err.message)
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
 <div className="flex items-center justify-between">
 <h2 className="font-heading text-2xl">Categories</h2>
 <Button onClick={startNew}>Add category</Button>
 </div>

 {editing && (
 <Card className="p-5" hover={false}>
 <h3 className="mb-3 font-heading text-lg">{isNew ? 'New Category' : 'Edit Category'}</h3>
 <form onSubmit={handleSave} className="grid gap-3 sm:grid-cols-2">
 <Input
 label="Name"
 value={formData.name}
 onChange={(e) => setFormData((p) => ({ ...p, name: e.target.value }))}
 required
 />
 <Input
 label="Slug"
 value={formData.slug}
 onChange={(e) => setFormData((p) => ({ ...p, slug: e.target.value }))}
 placeholder="my-category"
 />
 <Input
 label="Description"
 value={formData.description}
 onChange={(e) => setFormData((p) => ({ ...p, description: e.target.value }))}
 className="sm:col-span-2"
 />
 <Input
 label="Sort Order"
 type="number"
 value={formData.sort_order}
 onChange={(e) => setFormData((p) => ({ ...p, sort_order: parseInt(e.target.value) || 0 }))}
 />
 <div className="flex gap-2 sm:col-span-2">
 <Button type="submit" loading={saving}>{isNew ? 'Create' : 'Update'}</Button>
 <Button type="button" variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
 </div>
 </form>
 </Card>
 )}

 <AdminTable
 rows={categories}
 columns={[
 { key: 'name', label: 'Name', render: (r) => (
 <span className="font-medium">{r.name}</span>
 ) },
 { key: 'slug', label: 'Slug' },
 { key: 'description', label: 'Description', render: (r) => r.description || '—' },
 { key: 'sort_order', label: 'Order' },
 {
 key: 'action',
 label: 'Actions',
 render: (r) => (
 <div className="flex gap-1">
 <button onClick={() => startEdit(r)} className="rounded px-2 py-1 text-xs text-primary hover:bg-primary/5">Edit</button>
 <button onClick={() => setConfirmDelete(r)} className="rounded px-2 py-1 text-xs text-error hover:bg-error/5">Delete</button>
 </div>
 ),
 },
 ]}
 />

 {confirmDelete && (
 <ConfirmModal
 open={Boolean(confirmDelete)}
 title="Delete category"
 message={`Delete "${confirmDelete.name}"? This cannot be undone.`}
 confirmLabel="Delete"
 onConfirm={handleDelete}
 onClose={() => setConfirmDelete(null)}
 />
 )}
 </div>
 )
}

export default AdminCategories
