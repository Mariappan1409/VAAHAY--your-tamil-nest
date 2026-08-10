import { Link, useLocation, useNavigate } from 'react-router-dom'
import { PageWrapper } from '../../components/layout'
import { Alert } from '../../components/common'
import { Button, Card, Input } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { useForm } from '../../hooks/useForm'

function VerifyEmail() {
  const { verifyEmail } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const form = useForm({
    email: location.state?.email || '',
    code: '123456',
  })

  async function handleSubmit(event) {
    event.preventDefault()
    form.setError('')
    form.setLoading(true)
    try {
      await verifyEmail(form.values)
      form.setSuccess('Email verified. You can now log in.')
      setTimeout(() => navigate('/login'), 900)
    } catch (error) {
      form.setError(error.message)
    } finally {
      form.setLoading(false)
    }
  }

  return (
    <PageWrapper
      title="Verify your email"
      description="Enter the verification code sent to your inbox. Demo code: 123456"
      narrow
    >
      <Card>
        <form className="space-y-4" onSubmit={handleSubmit}>
          <Alert variant="error">{form.error}</Alert>
          <Alert variant="success">{form.success}</Alert>
          <Input label="Email" name="email" type="email" value={form.values.email} onChange={form.handleChange} required />
          <Input label="Verification code" name="code" value={form.values.code} onChange={form.handleChange} required />
          <Button type="submit" className="w-full" loading={form.loading}>
            Verify email
          </Button>
        </form>
        <p className="mt-6 text-center text-sm text-text-secondary">
          <Link to="/login" className="text-primary hover:underline">
            Back to login
          </Link>
        </p>
      </Card>
    </PageWrapper>
  )
}

export default VerifyEmail
