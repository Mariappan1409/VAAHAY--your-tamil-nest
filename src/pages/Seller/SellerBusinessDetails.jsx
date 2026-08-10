import { useLocation, useNavigate } from 'react-router-dom'
import { PageWrapper } from '../../components/layout'
import { Alert } from '../../components/common'
import { Button, Card, Input } from '../../components/ui'
import Textarea from '../../components/ui/Textarea'
import { useForm } from '../../hooks/useForm'

function SellerBusinessDetails() {
  const navigate = useNavigate()
  const location = useLocation()
  const account = location.state?.account

  const form = useForm({
    businessName: '',
    businessType: '',
    gstNumber: '',
    address: '',
  })

  if (!account) {
    return (
      <PageWrapper title="Business details" narrow>
        <Alert variant="error">Please start from seller registration.</Alert>
        <Button className="mt-4" to="/seller/register">
          Start registration
        </Button>
      </PageWrapper>
    )
  }

  function handleSubmit(event) {
    event.preventDefault()
    navigate('/seller/kyc', {
      state: {
        account,
        business: form.values,
      },
    })
  }

  return (
    <PageWrapper
      title="Business details"
      description="Step 2 of 3 — tell us about your brand or workshop."
      narrow
    >
      <Card>
        <form className="space-y-4" onSubmit={handleSubmit}>
          <Input label="Business name" name="businessName" value={form.values.businessName} onChange={form.handleChange} required />
          <Input label="Business type" name="businessType" value={form.values.businessType} onChange={form.handleChange} placeholder="Artisan, Wellness, Pantry..." required />
          <Input label="GST / Tax ID" name="gstNumber" value={form.values.gstNumber} onChange={form.handleChange} required />
          <Textarea label="Business address" name="address" value={form.values.address} onChange={form.handleChange} required />
          <Button type="submit" className="w-full">
            Continue to KYC
          </Button>
        </form>
      </Card>
    </PageWrapper>
  )
}

export default SellerBusinessDetails
