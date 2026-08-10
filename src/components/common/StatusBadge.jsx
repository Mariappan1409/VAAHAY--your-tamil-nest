import Badge from '../ui/Badge'

const map = {
  approved: 'success',
  active: 'success',
  published: 'success',
  paid: 'success',
  delivered: 'success',
  visible: 'success',
  pending: 'accent',
  pending_review: 'accent',
  under_review: 'accent',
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
  flagged: 'error',
  hidden: 'error',
  out_of_stock: 'error',
}

function StatusBadge({ status = '' }) {
  const key = String(status).toLowerCase().replace(/\s+/g, '_')
  const label = String(status).replace(/_/g, ' ')
  return <Badge variant={map[key] || 'secondary'}>{label}</Badge>
}

export default StatusBadge
