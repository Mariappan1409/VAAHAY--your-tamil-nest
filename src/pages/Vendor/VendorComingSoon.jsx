import { EmptyState } from '../../components/common'

/** Lightweight placeholder for Vendor stages not yet built. */
function VendorComingSoon({ title, description }) {
  return (
    <EmptyState
      title={title}
      description={
        description ||
        'This screen is not available yet and does not show sample store data.'
      }
    />
  )
}

export default VendorComingSoon
