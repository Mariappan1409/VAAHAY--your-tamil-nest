import { Link } from 'react-router-dom'
import { PageWrapper } from '../../components/layout'
import { Alert } from '../../components/common'
import { Button, Card, Input } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { useForm } from '../../hooks/useForm'

function ForgotPassword() {
  const { requestPasswordReset } = useAuth()
  const form = useForm({ email: '' })

  async function handleSubmit(event) {
    event.preventDefault()
    form.setError('')
    form.setSuccess('')
    form.setLoading(true)
    try {
      const result = await requestPasswordReset({ email: form.values.email })
      form.setSuccess(result.message)
    } catch (error) {
      form.setError(error.message)
    } finally {
      form.setLoading(false)
    }
  }

  return (
    <PageWrapper
      title="Forgot password"
      description="Enter your email and we’ll send reset instructions."
      narrow
    >
      <Card>
        <form className="space-y-4" onSubmit={handleSubmit}>
          <Alert variant="error">{form.error}</Alert>
          <Alert variant="success">{form.success}</Alert>
          <Input
            label="Email"
            name="email"
            type="email"
            value={form.values.email}
            onChange={form.handleChange}
            required
          />
          <Button type="submit" className="w-full" loading={form.loading}>
            Send reset link
          </Button>
        </form>
        <div className="mt-6 flex justify-between text-sm">
          <Link to="/login" className="text-primary hover:underline">
            Back to login
          </Link>
          <Link to="/reset-password" className="text-primary hover:underline">
            Opened the reset link?
          </Link>
        </div>
      </Card>
    </PageWrapper>
  )
}

export default ForgotPassword
