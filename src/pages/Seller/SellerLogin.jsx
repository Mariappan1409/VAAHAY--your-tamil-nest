import { Link, useNavigate } from 'react-router-dom'
import { PageWrapper } from '../../components/layout'
import { Alert } from '../../components/common'
import { Button, Card, Input } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { useForm } from '../../hooks/useForm'

function SellerLogin() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const form = useForm({ email: 'seller@vaahay.com', password: 'Seller@123' })

  async function handleSubmit(event) {
    event.preventDefault()
    form.setError('')
    form.setLoading(true)
    try {
      const session = await login({
        email: form.values.email,
        password: form.values.password,
      })
      if (session.role !== 'vendor') {
        throw new Error('This login is for seller accounts only.')
      }
      const status = (session.sellerStatus || session.vendor_status || 'APPROVED').toUpperCase()
      navigate(status === 'APPROVED' ? '/vendor' : '/seller/status')
    } catch (error) {
      form.setError(error.message)
    } finally {
      form.setLoading(false)
    }
  }

  return (
    <PageWrapper
      title="Seller login"
      description="Access your vendor panel and manage your VAAHAY store."
      narrow
    >
      <Card>
        <form className="space-y-4" onSubmit={handleSubmit}>
          <Alert variant="error">{form.error}</Alert>
          <Input label="Email" name="email" type="email" value={form.values.email} onChange={form.handleChange} required />
          <Input label="Password" name="password" type="password" value={form.values.password} onChange={form.handleChange} required />
          <Button type="submit" className="w-full" loading={form.loading}>
            Seller login
          </Button>
        </form>
        <p className="mt-6 text-center text-sm text-text-secondary">
          New seller?{' '}
          <Link to="/seller/register" className="font-medium text-primary hover:underline">
            Start registration
          </Link>
        </p>
        <p className="mt-3 text-center text-xs text-text-secondary">
          Demo: seller@vaahay.com / Seller@123
        </p>
      </Card>
    </PageWrapper>
  )
}

export default SellerLogin
