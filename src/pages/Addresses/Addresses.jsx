import { useEffect, useState } from 'react'
import { PageWrapper } from '../../components/layout'
import { Alert, EmptyState } from '../../components/common'
import { Button, Card, Input } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import {
  deleteAddress,
  getAddresses,
  saveAddress,
} from '../../services/orderService'
import { useForm } from '../../hooks/useForm'
import { MapPin } from 'lucide-react'

function Addresses() {
  const { user } = useAuth()
  const [addresses, setAddresses] = useState([])
  const [editingId, setEditingId] = useState(null)
  const form = useForm({
    full_name: user?.name || '',
    phone: user?.phone || '',
    line1: '',
    city: '',
    state: '',
    postalCode: '',
    country: 'India',
    is_default: false,
  })

  async function refresh() {
    try {
      const list = await getAddresses()
      setAddresses(Array.isArray(list) ? list : [])
    } catch {
      setAddresses([])
    }
  }

  useEffect(() => {
    if (!user?.id) return
    let active = true
    getAddresses()
      .then((list) => {
        if (active) setAddresses(Array.isArray(list) ? list : [])
      })
      .catch(() => {
        if (active) setAddresses([])
      })
    return () => {
      active = false
    }
  }, [user?.id])

  function startEdit(address) {
    setEditingId(address.id)
    form.setError('')
    form.setSuccess('')
    form.setValues({
      full_name: address.full_name || address.label || user?.name || '',
      phone: address.phone || user?.phone || '',
      line1: address.address_line1 || address.line1 || '',
      city: address.city || '',
      state: address.state || '',
      postalCode: address.postal_code || address.postalCode || address.pincode || '',
      country: address.country || 'India',
      is_default: Boolean(address.is_default ?? address.isDefault),
    })
  }

  function cancelEdit() {
    setEditingId(null)
    form.reset({
      full_name: user?.name || '',
      phone: user?.phone || '',
      line1: '',
      city: '',
      state: '',
      postalCode: '',
      country: 'India',
      is_default: false,
    })
  }

  async function handleSubmit(event) {
    event.preventDefault()
    form.setError('')
    form.setSuccess('')
    form.setLoading(true)
    try {
      await saveAddress({
        ...(editingId ? { id: editingId } : {}),
        full_name: form.values.full_name,
        phone: form.values.phone,
        address_line1: form.values.line1,
        line1: form.values.line1,
        city: form.values.city,
        state: form.values.state,
        postal_code: form.values.postalCode,
        pincode: form.values.postalCode,
        country: form.values.country || 'India',
        is_default: Boolean(form.values.is_default),
      })
      await refresh()
      setEditingId(null)
      form.reset({
        full_name: user?.name || '',
        phone: user?.phone || '',
        line1: '',
        city: '',
        state: '',
        postalCode: '',
        country: 'India',
        is_default: false,
      })
      form.setSuccess(editingId ? 'Address updated.' : 'Address saved.')
    } catch (error) {
      form.setError(error.message)
    } finally {
      form.setLoading(false)
    }
  }

  async function handleDelete(addressId) {
    form.setError('')
    try {
      await deleteAddress(addressId)
      if (editingId === addressId) cancelEdit()
      await refresh()
    } catch (error) {
      form.setError(error.message || 'Failed to remove address')
    }
  }

  return (
    <PageWrapper
      title="Address management"
      description="Save delivery addresses for faster checkout."
    >
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="font-heading text-2xl">{editingId ? 'Edit address' : 'Add address'}</h2>
          <form className="mt-4 space-y-4" onSubmit={handleSubmit}>
            <Alert variant="error">{form.error}</Alert>
            <Alert variant="success">{form.success}</Alert>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Full name" name="full_name" value={form.values.full_name} onChange={form.handleChange} required />
              <Input label="Phone" name="phone" value={form.values.phone} onChange={form.handleChange} required />
            </div>
            <Input label="Address line" name="line1" value={form.values.line1} onChange={form.handleChange} required />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="City" name="city" value={form.values.city} onChange={form.handleChange} required />
              <Input label="State" name="state" value={form.values.state} onChange={form.handleChange} required />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Postal code" name="postalCode" value={form.values.postalCode} onChange={form.handleChange} required />
              <Input label="Country" name="country" value={form.values.country} onChange={form.handleChange} required />
            </div>
            <label className="flex items-center gap-2 text-sm text-text-secondary">
              <input
                type="checkbox"
                name="is_default"
                checked={Boolean(form.values.is_default)}
                onChange={form.handleChange}
                className="accent-primary"
              />
              Set as default address
            </label>
            <div className="flex gap-2">
              <Button type="submit" loading={form.loading}>
                {editingId ? 'Update address' : 'Save address'}
              </Button>
              {editingId && (
                <Button type="button" variant="outline" onClick={cancelEdit}>
                  Cancel
                </Button>
              )}
            </div>
          </form>
        </Card>

        <div className="space-y-4">
          {addresses.length === 0 ? (
            <EmptyState
              icon={MapPin}
              title="No addresses yet"
              description="Add your first delivery address to continue checkout."
            />
          ) : (
            addresses.map((address) => (
              <Card key={address.id}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-heading text-xl text-text-primary">
                      {address.full_name || address.label || 'Saved address'}
                      {address.is_default || address.isDefault ? ' · Default' : ''}
                    </h3>
                    {address.phone ? (
                      <p className="mt-1 text-xs text-text-secondary">{address.phone}</p>
                    ) : null}
                    <p className="mt-2 text-sm text-text-secondary">
                      {address.address_line1 || address.line1}
                      <br />
                      {address.city}, {address.state} {address.postal_code || address.postalCode || address.pincode}
                      <br />
                      {address.country}
                    </p>
                  </div>
                  <div className="flex gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => startEdit(address)}
                    >
                      Edit
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDelete(address.id)}
                    >
                      Remove
                    </Button>
                  </div>
                </div>
              </Card>
            ))
          )}
        </div>
      </div>
    </PageWrapper>
  )
}

export default Addresses
