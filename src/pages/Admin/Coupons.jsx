import { useState } from 'react'
import { Button, Card, Input } from '../../components/ui'
import { AdminTable, StatusBadge } from '../../components/common'
import { coupons as couponData } from '../../data/admin'

function Coupons() {
  const [rows, setRows] = useState(couponData)
  const [code, setCode] = useState('')

  function addCoupon() {
    if (!code.trim()) return
    setRows((prev) => [
      {
        id: `cpn-${Date.now()}`,
        code: code.trim().toUpperCase(),
        discount: '10%',
        minOrder: 1000,
        start: '2026-08-10',
        end: '2026-09-10',
        usageLimit: 200,
        used: 0,
        status: 'active',
      },
      ...prev,
    ])
    setCode('')
  }

  return (
    <div className="space-y-4">
      <Card className="p-4" hover={false}>
        <h2 className="font-heading text-xl">Coupons & promotions</h2>
        <p className="mt-1 text-sm text-text-secondary">
          Manage discount codes, campaigns, featured vendors, and featured products (UI only).
        </p>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <Input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="New coupon code"
            containerClassName="flex-1"
          />
          <Button className="min-h-11" onClick={addCoupon}>
            Create coupon
          </Button>
        </div>
      </Card>

      <AdminTable
        rows={rows}
        emptyMessage="No coupons created yet."
        columns={[
          { key: 'code', label: 'Code', render: (r) => <span className="font-medium">{r.code}</span> },
          { key: 'discount', label: 'Discount' },
          { key: 'minOrder', label: 'Min order', render: (r) => `₹${r.minOrder}` },
          { key: 'start', label: 'Start' },
          { key: 'end', label: 'End' },
          {
            key: 'usage',
            label: 'Usage',
            render: (r) => `${r.used}/${r.usageLimit}`,
          },
          { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
          {
            key: 'actions',
            label: 'Actions',
            render: (r) => (
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setRows((prev) =>
                    prev.map((c) =>
                      c.id === r.id
                        ? {
                            ...c,
                            status: c.status === 'active' ? 'disabled' : 'active',
                          }
                        : c,
                    ),
                  )
                }
              >
                Toggle
              </Button>
            ),
          },
        ]}
        renderMobile={(r) => (
          <Card className="p-3" hover={false}>
            <div className="flex justify-between">
              <p className="font-medium">{r.code}</p>
              <StatusBadge status={r.status} />
            </div>
            <p className="mt-1 text-sm text-text-secondary">
              {r.discount} · {r.start} to {r.end}
            </p>
          </Card>
        )}
      />

      <div className="grid gap-3 md:grid-cols-2">
        <Card className="p-5" hover={false}>
          <h3 className="font-heading text-xl">Featured products</h3>
          <p className="mt-2 text-sm text-text-secondary">
            Placeholder controls for featuring marketplace products on the homepage.
          </p>
        </Card>
        <Card className="p-5" hover={false}>
          <h3 className="font-heading text-xl">Featured vendors</h3>
          <p className="mt-2 text-sm text-text-secondary">
            Placeholder controls for spotlighting independent sellers.
          </p>
        </Card>
      </div>
    </div>
  )
}

export default Coupons
