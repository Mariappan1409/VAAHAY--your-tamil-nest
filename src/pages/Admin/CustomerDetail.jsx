import { Link, useParams } from 'react-router-dom'
import { Button, Card } from '../../components/ui'
import { StatusBadge } from '../../components/common'
import { customers, formatINR } from '../../data/admin'

function CustomerDetail() {
  const { customerId } = useParams()
  const customer = customers.find((c) => c.id === customerId)

  if (!customer) {
    return (
      <Card className="p-6" hover={false}>
        Customer not found.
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
          <h2 className="font-heading text-3xl">{customer.name}</h2>
          <p className="text-sm text-text-secondary">{customer.email}</p>
        </div>
        <StatusBadge status={customer.status} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ['Country', customer.country],
          ['Orders', customer.orders],
          ['Total spend', formatINR(customer.spent)],
          ['Joined', customer.joined],
        ].map(([label, value]) => (
          <Card key={label} className="p-4" hover={false}>
            <p className="text-xs text-text-secondary">{label}</p>
            <p className="mt-1 text-lg font-semibold">{value}</p>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {['Orders', 'Addresses', 'Wishlist', 'Reviews'].map((section) => (
          <Card key={section} className="p-5" hover={false}>
            <h3 className="font-heading text-xl">{section}</h3>
            <p className="mt-2 text-sm text-text-secondary">
              Placeholder for customer {section.toLowerCase()}.
            </p>
          </Card>
        ))}
      </div>
    </div>
  )
}

export default CustomerDetail
