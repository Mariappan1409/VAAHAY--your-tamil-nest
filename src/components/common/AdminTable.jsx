import { cn } from '../../utils/cn'

/**
 * Responsive admin table: desktop table + optional mobile card rendering via renderMobile.
 */
function AdminTable({
  columns = [],
  rows = [],
  rowKey = 'id',
  selected = [],
  onToggleRow,
  onToggleAll,
  renderMobile,
  emptyMessage = 'No records found.',
  className = '',
}) {
  const allSelected = rows.length > 0 && selected.length === rows.length

  if (!rows.length) {
    return (
      <div className="rounded-xl border border-dashed border-secondary/60 bg-white px-4 py-12 text-center text-sm text-text-secondary">
        {emptyMessage}
      </div>
    )
  }

  return (
    <div className={cn('overflow-hidden rounded-xl border border-secondary/40 bg-white', className)}>
      {/* Mobile cards */}
      {renderMobile && (
        <div className="space-y-3 p-3 md:hidden">
          {rows.map((row) => (
            <div key={row[rowKey]}>{renderMobile(row)}</div>
          ))}
        </div>
      )}

      {/* Desktop table */}
      <div className={cn('overflow-x-auto', renderMobile ? 'hidden md:block' : 'block')}>
        <table className="min-w-full text-left text-sm">
          <thead className="sticky top-0 z-10 bg-background/95 backdrop-blur">
            <tr className="border-b border-secondary/40 text-xs uppercase tracking-[0.1em] text-text-secondary">
              {onToggleAll && (
                <th className="px-4 py-3">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={onToggleAll}
                    aria-label="Select all"
                    className="accent-primary"
                  />
                </th>
              )}
              {columns.map((col) => (
                <th key={col.key} className={cn('whitespace-nowrap px-4 py-3 font-medium', col.className)}>
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row[rowKey]}
                className="border-b border-secondary/30 last:border-0 hover:bg-background/70"
              >
                {onToggleRow && (
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      checked={selected.includes(row[rowKey])}
                      onChange={() => onToggleRow(row[rowKey])}
                      aria-label={`Select ${row[rowKey]}`}
                      className="accent-primary"
                    />
                  </td>
                )}
                {columns.map((col) => (
                  <td key={col.key} className={cn('px-4 py-3 align-middle text-text-primary', col.className)}>
                    {col.render ? col.render(row) : row[col.key]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export default AdminTable
