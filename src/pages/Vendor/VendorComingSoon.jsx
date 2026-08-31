import { EmptyState } from '../../components/common'

/** Lightweight placeholder for Vendor stages not yet built. */
function VendorComingSoon({ title, description, stage = 'later' }) {
  return (
    <EmptyState
      title={title}
      description={
        description ||
        `This section is planned for Stage ${stage}. Navigation and routing are ready.`
      }
    />
  )
}

export default VendorComingSoon
