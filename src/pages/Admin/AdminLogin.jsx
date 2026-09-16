import { Link, useNavigate } from 'react-router-dom'
import { PageWrapper } from '../../components/layout'
import { Alert } from '../../components/common'
import { Button, Card, Input } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { useForm } from '../../hooks/useForm'

function AdminLogin() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const form = useForm({ email: 'admin@vaahay.com', password: 'Admin@123' })

  async function handleSubmit(event) {
    event.preventDefault()
    form.setError('')
    form.setLoading(true)
    try {
      const session = await login({
        email: form.values.email,
        password: form.values.password,
      })
      if (session.role !== 'super_admin') {
        throw new Error('This login is for Super Admin accounts only.')
      }
      navigate('/admin')
    } catch (error) {
      form.setError(error.message)
    } finally {
      form.setLoading(false)
    }
  }

  return (
    <PageWrapper
      title="Admin secure login"
      description="Restricted access for VAAHAY super administrators."
      narrow
    >
      <Card>
        <form className="space-y-4" onSubmit={handleSubmit}>
          <Alert variant="error">{form.error}</Alert>
          <Input label="Admin email" name="email" type="email" value={form.values.email} onChange={form.handleChange} required />
          <Input label="Password" name="password" type="password" value={form.values.password} onChange={form.handleChange} required />
          <div className="flex justify-end">
            <Link to="/admin/forgot-password" className="text-sm text-primary hover:underline">
              Forgot password?
            </Link>
          </div>
          <Button type="submit" variant="secondary" className="w-full" loading={form.loading}>
            Access dashboard
          </Button>
        </form>
        <p className="mt-3 text-center text-xs text-text-secondary">
          Demo: admin@vaahay.com / Admin@123
        </p>
      </Card>
    </PageWrapper>
  )
}

export default AdminLogin
