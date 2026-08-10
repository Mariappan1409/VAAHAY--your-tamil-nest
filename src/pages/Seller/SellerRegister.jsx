import { Link, useNavigate } from 'react-router-dom'
import { PageWrapper } from '../../components/layout'
import { Alert } from '../../components/common'
import { Button, Card, Input } from '../../components/ui'
import { useForm } from '../../hooks/useForm'

function SellerRegister() {
  const navigate = useNavigate()
  const form = useForm({
    name: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
  })

  function handleSubmit(event) {
    event.preventDefault()
    form.setError('')

    if (form.values.password !== form.values.confirmPassword) {
      form.setError('Passwords do not match.')
      return
    }

    navigate('/seller/business-details', { state: { account: form.values } })
  }

  return (
    <PageWrapper
      title="Seller registration"
      description="Step 1 of 3 — create your seller account credentials."
      narrow
    >
      <Card>
        <form className="space-y-4" onSubmit={handleSubmit}>
          <Alert variant="error">{form.error}</Alert>
          <Input label="Full name" name="name" value={form.values.name} onChange={form.handleChange} required />
          <Input label="Email" name="email" type="email" value={form.values.email} onChange={form.handleChange} required />
          <Input label="Phone" name="phone" value={form.values.phone} onChange={form.handleChange} required />
          <Input label="Password" name="password" type="password" value={form.values.password} onChange={form.handleChange} required />
          <Input label="Confirm password" name="confirmPassword" type="password" value={form.values.confirmPassword} onChange={form.handleChange} required />
          <Button type="submit" className="w-full">
            Continue to business details
          </Button>
        </form>
        <p className="mt-6 text-center text-sm text-text-secondary">
          Already registered?{' '}
          <Link to="/seller/login" className="font-medium text-primary hover:underline">
            Seller login
          </Link>
        </p>
      </Card>
    </PageWrapper>
  )
}

export default SellerRegister
