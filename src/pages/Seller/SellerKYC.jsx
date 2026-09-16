import { useLocation, useNavigate } from 'react-router-dom'
import { PageWrapper } from '../../components/layout'
import { Alert } from '../../components/common'
import { Button, Card, Input } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { useForm } from '../../hooks/useForm'

function SellerKYC() {
  const { registerSeller } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const account = location.state?.account
  const business = location.state?.business

  const form = useForm({
    idProof: '',
    addressProof: '',
    bankProof: '',
  })

  if (!account || !business) {
    return (
      <PageWrapper title="KYC documents" narrow>
        <Alert variant="error">Please complete the previous seller steps first.</Alert>
        <Button className="mt-4" to="/seller/register">
          Start registration
        </Button>
      </PageWrapper>
    )
  }

  async function handleSubmit(event) {
    event.preventDefault()
    form.setError('')
    form.setLoading(true)
    try {
      await registerSeller({
        ...account,
        business,
        kyc: {
          idProof: form.values.idProof || 'uploaded',
          addressProof: form.values.addressProof || 'uploaded',
          bankProof: form.values.bankProof || 'uploaded',
        },
      })
      navigate('/seller/status')
    } catch (error) {
      form.setError(error.message || 'Registration failed')
    } finally {
      form.setLoading(false)
    }
  }

  return (
    <PageWrapper
      title="KYC documents"
      description="Step 3 of 3 — upload verification documents. Filenames are stored as placeholders only."
      narrow
    >
      <Card>
        <form className="space-y-4" onSubmit={handleSubmit}>
          <Alert variant="error">{form.error}</Alert>
          <Input label="Government ID proof" name="idProof" type="file" onChange={form.handleChange} />
          <Input label="Address proof" name="addressProof" type="file" onChange={form.handleChange} />
          <Input label="Bank proof" name="bankProof" type="file" onChange={form.handleChange} />
          <Button type="submit" className="w-full" loading={form.loading}>
            Submit for approval
          </Button>
        </form>
      </Card>
    </PageWrapper>
  )
}

export default SellerKYC
