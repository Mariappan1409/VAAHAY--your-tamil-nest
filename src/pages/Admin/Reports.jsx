import { useState } from 'react'
import { Button, Card } from '../../components/ui'

const reportTypes = [
  'Sales Report',
  'Orders Report',
  'Vendor Report',
  'Customer Report',
  'Commission Report',
  'Payout Report',
  'Product Report',
]

function Reports() {
  const [selected, setSelected] = useState(reportTypes[0])
  const [generated, setGenerated] = useState(false)

  return (
    <div className="space-y-4">
      <Card className="p-4 sm:p-5" hover={false}>
        <h2 className="font-heading text-xl">Generate marketplace reports</h2>
        <p className="mt-1 text-sm text-text-secondary">
          Filter and export reports. Export actions are placeholders.
        </p>

        <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <select
            value={selected}
            onChange={(e) => {
              setSelected(e.target.value)
              setGenerated(false)
            }}
            className="h-11 rounded-lg border border-secondary/70 bg-white px-3 text-sm"
          >
            {reportTypes.map((type) => (
              <option key={type}>{type}</option>
            ))}
          </select>
          <input
            type="date"
            className="h-11 rounded-lg border border-secondary/70 bg-white px-3 text-sm"
            defaultValue="2026-08-01"
          />
          <select className="h-11 rounded-lg border border-secondary/70 bg-white px-3 text-sm">
            <option>All vendors</option>
            <option>Tamil Roots Store</option>
            <option>Nilgiri Botanics</option>
          </select>
          <select className="h-11 rounded-lg border border-secondary/70 bg-white px-3 text-sm">
            <option>All countries</option>
            <option>India</option>
            <option>USA</option>
            <option>Malaysia</option>
            <option>Singapore</option>
            <option>Sri Lanka</option>
          </select>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <Button className="min-h-11" onClick={() => setGenerated(true)}>
            Generate Report
          </Button>
          <Button variant="outline" className="min-h-11" disabled={!generated}>
            Export CSV
          </Button>
          <Button variant="outline" className="min-h-11" disabled={!generated}>
            Export Excel
          </Button>
        </div>
      </Card>

      <Card className="p-6" hover={false}>
        {generated ? (
          <div>
            <h3 className="font-heading text-2xl">{selected} ready</h3>
            <p className="mt-2 text-sm text-text-secondary">
              Mock report generated for the selected filters. Connect a reporting
              service in a later phase to download real files.
            </p>
            <div className="mt-4 overflow-hidden rounded-lg border border-secondary/40">
              <div className="grid grid-cols-4 bg-background px-3 py-2 text-xs font-medium uppercase tracking-[0.1em] text-text-secondary">
                <span>Metric</span>
                <span>Value</span>
                <span>Change</span>
                <span>Period</span>
              </div>
              {[
                ['Gross sales', '₹12,48,500', '+12.4%', 'Aug 2026'],
                ['Commission', '₹1,86,420', '+8.7%', 'Aug 2026'],
                ['Orders', '2,438', '+5.2%', 'Aug 2026'],
              ].map((row) => (
                <div
                  key={row[0]}
                  className="grid grid-cols-4 border-t border-secondary/30 px-3 py-2 text-sm"
                >
                  {row.map((cell) => (
                    <span key={cell}>{cell}</span>
                  ))}
                </div>
              ))}
            </div>
          </div>
        ) : (
          <p className="text-sm text-text-secondary">
            Choose filters and generate a report to preview results.
          </p>
        )}
      </Card>
    </div>
  )
}

export default Reports
