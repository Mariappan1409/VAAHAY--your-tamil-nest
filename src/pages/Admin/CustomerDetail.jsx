import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Button, Card } from '../../components/ui'
import { StatusBadge, LoadingSpinner } from '../../components/common'
import { getCustomerById } from '../../services/adminService'
import { formatINR } from '../../services/vendorService'

function CustomerDetail() {
  const { customerId } = useParams()
  const [customer, setCustomer] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    getCustomerById(customerId)
      .then((data) => {
        if (!active) return
        setCustomer(data)
      })
      .catch((err) => {
        if (!active) return
        setError(err.message || 'Failed to load customer')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [customerId])

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <LoadingSpinner label="Loading customer" />
      </div>
    )
  }

  if (error || !customer) {
    return (
      <Card className="p-6" hover={false}>
        {error || 'Customer not found.'}
        <Button to="/admin/customers" className="mt-4" variant="outline">
          Back
        </Button>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      <Link to="/admin/customers" className="text-sm text-primary hover:underline">
        ← Customers
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-heading text-3xl">{customer.full_name || 'Customer'}</h2>
          <p className="text-sm text-text-secondary">{customer.email || '—'}</p>
          {customer.phone ? (
            <p className="text-sm text-text-secondary">{customer.phone}</p>
          ) : null}
        </div>
        <StatusBadge status={customer.status || 'ACTIVE'} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ['Phone', customer.phone || '—'],
          ['Orders', customer.order_count ?? customer.orders?.length ?? 0],
          ['Total spend', formatINR(customer.total_spend || 0)],
          [
            'Joined',
            customer.created_at
              ? new Date(customer.created_at).toLocaleDateString('en-IN')
              : '—',
          ],
        ].map(([label, value]) => (
          <Card key={label} className="p-4" hover={false}>
            <p className="text-xs text-text-secondary">{label}</p>
            <p className="mt-1 text-lg font-semibold">{value}</p>
          </Card>
        ))}
      </div>

      <Card className="p-5" hover={false}>
        <h3 className="font-heading text-xl">Orders</h3>
        {(customer.orders || []).length === 0 ? (
          <p className="mt-2 text-sm text-text-secondary">No orders yet.</p>
        ) : (
          <ul className="mt-3 space-y-2 text-sm">
            {customer.orders.map((o) => (
              <li
                key={o.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-secondary/40 px-3 py-2"
              >
                <span>{o.order_number || o.id.slice(0, 8)}</span>
                <StatusBadge status={o.status} />
                <span>{formatINR(o.total)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="p-5" hover={false}>
        <h3 className="font-heading text-xl">Addresses</h3>
        {(customer.addresses || []).length === 0 ? (
          <p className="mt-2 text-sm text-text-secondary">No saved addresses.</p>
        ) : (
          <ul className="mt-3 space-y-2 text-sm">
            {customer.addresses.map((a) => (
              <li key={a.id} className="rounded-lg border border-secondary/40 px-3 py-2">
                {a.full_name || a.name} · {a.address_line1 || a.line1} · {a.city} ·{' '}
                {a.postal_code || a.pincode}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}

export default CustomerDetail
