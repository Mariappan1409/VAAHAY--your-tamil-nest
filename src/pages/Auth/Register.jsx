import { Link, useNavigate } from 'react-router-dom'
import { PageWrapper } from '../../components/layout'
import { Alert } from '../../components/common'
import { Button, Card, Input } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { useForm } from '../../hooks/useForm'

function Register() {
  const { registerCustomer } = useAuth()
  const navigate = useNavigate()
  const form = useForm({
    name: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
  })

  async function handleSubmit(event) {
    event.preventDefault()
    form.setError('')

    if (form.values.password !== form.values.confirmPassword) {
      form.setError('Passwords do not match.')
      return
    }

    form.setLoading(true)
    try {
      await registerCustomer(form.values)
      navigate('/verify-email', { state: { email: form.values.email } })
    } catch (error) {
      form.setError(error.message)
    } finally {
      form.setLoading(false)
    }
  }

  return (
    <PageWrapper
      title="Create your account"
      description="Join VAAHAY to shop curated products and track your orders."
      narrow
    >
      <Card>
        <form className="space-y-4" onSubmit={handleSubmit}>
          <Alert variant="error">{form.error}</Alert>
          <Input label="Full name" name="name" value={form.values.name} onChange={form.handleChange} required />
          <Input label="Email" name="email" type="email" value={form.values.email} onChange={form.handleChange} required />
          <Input label="Phone" name="phone" value={form.values.phone} onChange={form.handleChange} />
          <Input label="Password" name="password" type="password" value={form.values.password} onChange={form.handleChange} required />
          <Input label="Confirm password" name="confirmPassword" type="password" value={form.values.confirmPassword} onChange={form.handleChange} required />
          <Button type="submit" className="w-full" loading={form.loading}>
            Register
          </Button>
        </form>
        <p className="mt-6 text-center text-sm text-text-secondary">
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-primary hover:underline">
            Login
          </Link>
        </p>
      </Card>
    </PageWrapper>
  )
}

export default Register
