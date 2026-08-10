import { cn } from '../../utils/cn'

/** Lightweight SVG chart — no external chart library. */
function SimpleChart({
  data = [],
  series = [{ key: 'gross', label: 'Gross Sales', color: '#2F5D50' }],
  height = 220,
  className = '',
}) {
  if (!data.length) {
    return (
      <div className="flex h-52 items-center justify-center text-sm text-text-secondary">
        No chart data
      </div>
    )
  }

  const width = 640
  const padding = { top: 16, right: 16, bottom: 28, left: 36 }
  const innerW = width - padding.left - padding.right
  const innerH = height - padding.top - padding.bottom
  const max = Math.max(
    ...data.flatMap((row) => series.map((s) => Number(row[s.key]) || 0)),
    1,
  )

  function point(index, value) {
    const x = padding.left + (index / Math.max(data.length - 1, 1)) * innerW
    const y = padding.top + innerH - (value / max) * innerH
    return { x, y }
  }

  return (
    <div className={cn('w-full overflow-x-auto', className)}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto min-w-full"
        role="img"
        aria-label="Sales analytics chart"
      >
        {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
          const y = padding.top + innerH - tick * innerH
          return (
            <g key={tick}>
              <line
                x1={padding.left}
                x2={width - padding.right}
                y1={y}
                y2={y}
                stroke="#E8E2D6"
                strokeWidth="1"
              />
              <text
                x={padding.left - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-text-secondary"
                fontSize="10"
              >
                {Math.round(max * tick)}
              </text>
            </g>
          )
        })}

        {series.map((s) => {
          const path = data
            .map((row, i) => {
              const { x, y } = point(i, Number(row[s.key]) || 0)
              return `${i === 0 ? 'M' : 'L'} ${x} ${y}`
            })
            .join(' ')
          return (
            <path
              key={s.key}
              d={path}
              fill="none"
              stroke={s.color}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )
        })}

        {data.map((row, i) => {
          const { x } = point(i, 0)
          return (
            <text
              key={row.label}
              x={x}
              y={height - 8}
              textAnchor="middle"
              className="fill-text-secondary"
              fontSize="10"
            >
              {row.label}
            </text>
          )
        })}
      </svg>

      <div className="mt-3 flex flex-wrap gap-4 px-1">
        {series.map((s) => (
          <div key={s.key} className="flex items-center gap-2 text-xs text-text-secondary">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />
            {s.label}
          </div>
        ))}
      </div>
    </div>
  )
}

export default SimpleChart
