import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button, Card, Input } from '../../components/ui'
import { AdminTable, StatusBadge } from '../../components/common'
import { customers as customerData, formatINR } from '../../data/admin'

function Customers() {
  const [query, setQuery] = useState('')
  const [country, setCountry] = useState('all')

  const filtered = useMemo(() => {
    return customerData.filter((c) => {
      const q = query.toLowerCase()
      const matchQ =
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q)
      const matchC = country === 'all' || c.country === country
      return matchQ && matchC
    })
  }, [query, country])

  return (
    <div className="space-y-4">
      <Card className="grid gap-3 p-4 md:grid-cols-3" hover={false}>
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search customer or email"
          containerClassName="md:col-span-2"
        />
        <select
          value={country}
          onChange={(e) => setCountry(e.target.value)}
          className="h-11 rounded-lg border border-secondary/70 bg-white px-3 text-sm"
        >
          <option value="all">All countries</option>
          {['India', 'USA', 'Malaysia', 'Singapore', 'Sri Lanka'].map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </Card>

      <AdminTable
        rows={filtered}
        emptyMessage="No customers found."
        columns={[
          {
            key: 'name',
            label: 'Customer',
            render: (r) => (
              <Link to={`/admin/customers/${r.id}`} className="font-medium text-primary hover:underline">
                {r.name}
              </Link>
            ),
          },
          { key: 'email', label: 'Email' },
          { key: 'country', label: 'Country' },
          { key: 'orders', label: 'Orders' },
          { key: 'spent', label: 'Total spent', render: (r) => formatINR(r.spent) },
          { key: 'joined', label: 'Joined' },
          { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
          {
            key: 'actions',
            label: 'Actions',
            render: (r) => (
              <Button to={`/admin/customers/${r.id}`} size="sm" variant="outline">
                View
              </Button>
            ),
          },
        ]}
        renderMobile={(r) => (
          <Card className="p-3" hover={false}>
            <Link to={`/admin/customers/${r.id}`} className="font-medium text-primary">
              {r.name}
            </Link>
            <p className="mt-1 text-sm text-text-secondary">
              {r.country} · {formatINR(r.spent)}
            </p>
          </Card>
        )}
      />
    </div>
  )
}

export default Customers
