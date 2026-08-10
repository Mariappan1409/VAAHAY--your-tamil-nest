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
  const form = useForm({
    label: 'Home',
    line1: '',
    city: '',
    state: '',
    postalCode: '',
    country: 'India',
  })

  useEffect(() => {
    getAddresses(user.id).then(setAddresses)
  }, [user.id])

  async function handleSubmit(event) {
    event.preventDefault()
    form.setError('')
    form.setLoading(true)
    try {
      const next = await saveAddress(user.id, form.values)
      setAddresses(next)
      form.reset()
      form.setSuccess('Address saved.')
    } catch (error) {
      form.setError(error.message)
    } finally {
      form.setLoading(false)
    }
  }

  async function handleDelete(addressId) {
    const next = await deleteAddress(user.id, addressId)
    setAddresses(next)
  }

  return (
    <PageWrapper
      title="Address management"
      description="Save delivery addresses for faster checkout."
    >
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="font-heading text-2xl">Add address</h2>
          <form className="mt-4 space-y-4" onSubmit={handleSubmit}>
            <Alert variant="error">{form.error}</Alert>
            <Alert variant="success">{form.success}</Alert>
            <Input label="Label" name="label" value={form.values.label} onChange={form.handleChange} required />
            <Input label="Address line" name="line1" value={form.values.line1} onChange={form.handleChange} required />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="City" name="city" value={form.values.city} onChange={form.handleChange} required />
              <Input label="State" name="state" value={form.values.state} onChange={form.handleChange} required />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Postal code" name="postalCode" value={form.values.postalCode} onChange={form.handleChange} required />
              <Input label="Country" name="country" value={form.values.country} onChange={form.handleChange} required />
            </div>
            <Button type="submit" loading={form.loading}>
              Save address
            </Button>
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
                      {address.label}
                      {address.isDefault ? ' · Default' : ''}
                    </h3>
                    <p className="mt-2 text-sm text-text-secondary">
                      {address.line1}
                      <br />
                      {address.city}, {address.state} {address.postalCode}
                      <br />
                      {address.country}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleDelete(address.id)}
                  >
                    Remove
                  </Button>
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
