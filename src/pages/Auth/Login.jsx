import { Link, useLocation, useNavigate } from 'react-router-dom'
import { PageWrapper } from '../../components/layout'
import { Alert } from '../../components/common'
import { Button, Card, Input } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { useForm } from '../../hooks/useForm'

function Login() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = location.state?.from || '/'
  const form = useForm({ email: 'customer@vaahay.com', password: 'password123' })

  async function handleSubmit(event) {
    event.preventDefault()
    form.setError('')
    form.setLoading(true)
    try {
      const session = await login({
        email: form.values.email,
        password: form.values.password,
        expectedRole: 'customer',
      })
      navigate(session.role === 'customer' ? from : '/', { replace: true })
    } catch (error) {
      form.setError(error.message)
    } finally {
      form.setLoading(false)
    }
  }

  return (
    <PageWrapper
      title="Welcome back"
      description="Sign in to manage your orders, wishlist, and profile."
      narrow
    >
      <Card>
        <form className="space-y-4" onSubmit={handleSubmit}>
          <Alert variant="error">{form.error}</Alert>
          <Input
            label="Email"
            name="email"
            type="email"
            value={form.values.email}
            onChange={form.handleChange}
            required
          />
          <Input
            label="Password"
            name="password"
            type="password"
            value={form.values.password}
            onChange={form.handleChange}
            required
          />
          <div className="flex justify-end">
            <Link to="/forgot-password" className="text-sm text-primary hover:underline">
              Forgot password?
            </Link>
          </div>
          <Button type="submit" className="w-full" loading={form.loading}>
            Login
          </Button>
        </form>
        <p className="mt-6 text-center text-sm text-text-secondary">
          New to VAAHAY?{' '}
          <Link to="/register" className="font-medium text-primary hover:underline">
            Create an account
          </Link>
        </p>
        <p className="mt-3 text-center text-xs text-text-secondary">
          Demo: customer@vaahay.com / password123
        </p>
      </Card>
    </PageWrapper>
  )
}

export default Login
