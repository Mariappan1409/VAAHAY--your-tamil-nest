import { useEffect, useState } from 'react'
import { Button, Card } from '../../components/ui'
import { formatINR, getReports, getVendors } from '../../services/adminService'

const reportTypes = [
  { id: 'sales', label: 'Sales Report' },
  { id: 'orders', label: 'Orders Report' },
  { id: 'vendor', label: 'Vendor Report' },
  { id: 'customer', label: 'Customer Report' },
  { id: 'commission', label: 'Commission Report' },
  { id: 'payout', label: 'Payout Report' },
  { id: 'product', label: 'Product Report' },
]

function Reports() {
  const [selected, setSelected] = useState(reportTypes[0].id)
  const [fromDate, setFromDate] = useState('')
  const [vendorId, setVendorId] = useState('')
  const [country, setCountry] = useState('ALL')
  const [vendors, setVendors] = useState([])
  const [report, setReport] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    getVendors({ limit: 100 })
      .then((res) => {
        if (active) setVendors(res.items || [])
      })
      .catch(() => {
        if (active) setVendors([])
      })
    return () => {
      active = false
    }
  }, [])

  const selectedLabel = reportTypes.find((r) => r.id === selected)?.label || 'Report'

  async function handleGenerate() {
    setLoading(true)
    setError('')
    try {
      const data = await getReports(selected, {
        from: fromDate || undefined,
        vendor_id: vendorId || undefined,
        country: country !== 'ALL' ? country : undefined,
      })
      setReport(data)
    } catch (err) {
      setError(err.message || 'Failed to generate report')
      setReport(null)
    } finally {
      setLoading(false)
    }
  }

  function formatMetricValue(row) {
    if (row.format === 'currency') return formatINR(row.value)
    return String(row.value ?? 0)
  }

  function handleExportCsv() {
    if (!report?.metrics?.length) return
    const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`
    const header = ['Metric', 'Value', 'Details', 'Period'].join(',')
    const lines = report.metrics.map((row) =>
      [row.metric, formatMetricValue(row), row.detail, row.period].map(escapeCsv).join(','),
    )
    const blob = new Blob([[header, ...lines].join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `vaahay-${selected}-report.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-4">
      <Card className="p-4 sm:p-5" hover={false}>
        <h2 className="font-heading text-xl">Generate marketplace reports</h2>
        <p className="mt-1 text-sm text-text-secondary">
          Filter live marketplace data and export results as CSV.
        </p>

        <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <select
            value={selected}
            onChange={(e) => {
              setSelected(e.target.value)
              setReport(null)
            }}
            className="h-11 rounded-lg border border-secondary/70 bg-white px-3 text-sm"
          >
            {reportTypes.map((type) => (
              <option key={type.id} value={type.id}>
                {type.label}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="h-11 rounded-lg border border-secondary/70 bg-white px-3 text-sm"
          />
          <select
            value={vendorId}
            onChange={(e) => setVendorId(e.target.value)}
            className="h-11 rounded-lg border border-secondary/70 bg-white px-3 text-sm"
          >
            <option value="">All vendors</option>
            {vendors.map((v) => (
              <option key={v.id} value={v.id}>
                {v.store_name}
              </option>
            ))}
          </select>
          <select
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            className="h-11 rounded-lg border border-secondary/70 bg-white px-3 text-sm"
          >
            <option value="ALL">All countries</option>
            <option value="India">India</option>
            <option value="USA">USA</option>
            <option value="Malaysia">Malaysia</option>
            <option value="Singapore">Singapore</option>
            <option value="Sri Lanka">Sri Lanka</option>
          </select>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <Button className="min-h-11" loading={loading} onClick={handleGenerate}>
            Generate Report
          </Button>
          <Button
            variant="outline"
            className="min-h-11"
            disabled={!report?.metrics?.length}
            onClick={handleExportCsv}
          >
            Export CSV
          </Button>
        </div>
        {error ? <p className="mt-3 text-sm text-error">{error}</p> : null}
      </Card>

      <Card className="p-6" hover={false}>
        {report ? (
          <div>
            <h3 className="font-heading text-2xl">{selectedLabel} ready</h3>
            <p className="mt-2 text-sm text-text-secondary">
              Calculated from database records ({report.period}).
            </p>
            <div className="mt-4 overflow-hidden rounded-lg border border-secondary/40">
              <div className="grid grid-cols-4 bg-background px-3 py-2 text-xs font-medium uppercase tracking-[0.1em] text-text-secondary">
                <span>Metric</span>
                <span>Value</span>
                <span>Details</span>
                <span>Period</span>
              </div>
              {(report.metrics || []).map((row) => (
                <div
                  key={row.metric}
                  className="grid grid-cols-4 border-t border-secondary/30 px-3 py-2 text-sm"
                >
                  <span>{row.metric}</span>
                  <span>{formatMetricValue(row)}</span>
                  <span>{row.detail}</span>
                  <span>{row.period}</span>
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
