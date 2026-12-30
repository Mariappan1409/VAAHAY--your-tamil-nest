/**
 * Input validation and PostgREST query-safety helpers.
 */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isValidUuid(value) {
  return typeof value === 'string' && UUID_RE.test(value.trim())
}

/**
 * Strip PostgREST filter syntax metacharacters before interpolating into .or() strings.
 */
export function sanitizeSearch(value, maxLen = 100) {
  if (typeof value !== 'string') return ''
  return value
    .trim()
    .slice(0, maxLen)
    .replace(/[,()\\*]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function parsePagination(query = {}, { defaultLimit = 20, maxLimit = 100 } = {}) {
  const rawPage = Number.parseInt(query.page, 10)
  const rawLimit = Number.parseInt(query.limit, 10)
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1
  const limit = Number.isFinite(rawLimit) && rawLimit >= 1 ? Math.min(rawLimit, maxLimit) : defaultLimit
  const from = (page - 1) * limit
  const to = from + limit - 1
  return { page, limit, from, to }
}

export function parseFiniteNumber(value) {
  if (value === undefined || value === null || value === '') return null
  const num = Number(value)
  return Number.isFinite(num) ? num : Number.NaN
}

export function parseNonNegativeInt(value) {
  if (value === undefined || value === null || value === '') return null
  const str = String(value).trim()
  if (!/^-?\d+$/.test(str)) return Number.NaN
  const num = Number.parseInt(str, 10)
  return Number.isFinite(num) && num >= 0 ? num : Number.NaN
}

export function parsePositiveInt(value) {
  if (value === undefined || value === null || value === '') return null
  const str = String(value).trim()
  if (!/^-?\d+$/.test(str)) return Number.NaN
  const num = Number.parseInt(str, 10)
  return Number.isFinite(num) && num >= 1 ? num : Number.NaN
}
