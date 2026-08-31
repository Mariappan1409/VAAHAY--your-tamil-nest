import Badge from '../ui/Badge'

const map = {
  approved: 'success',
  active: 'success',
  published: 'success',
  paid: 'success',
  delivered: 'success',
  visible: 'success',
  in_stock: 'success',
  placed: 'accent',
  pending: 'accent',
  pending_review: 'accent',
  under_review: 'accent',
  requested: 'accent',
  low_stock: 'accent',
  packed: 'secondary',
  processing: 'secondary',
  confirmed: 'primary',
  shipped: 'primary',
  draft: 'secondary',
  disabled: 'secondary',
  expired: 'secondary',
  inactive: 'secondary',
  suspended: 'error',
  rejected: 'error',
  cancelled: 'error',
  refunded: 'error',
  returned: 'error',
  return_requested: 'accent',
  flagged: 'error',
  hidden: 'error',
  out_of_stock: 'error',
  blocked: 'error',
}

function StatusBadge({ status = '' }) {
  const key = String(status).toLowerCase().replace(/\s+/g, '_')
  const label = String(status).replace(/_/g, ' ')
  return <Badge variant={map[key] || 'secondary'}>{label}</Badge>
}

export default StatusBadge
