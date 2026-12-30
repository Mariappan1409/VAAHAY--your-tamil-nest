import { useMemo } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { PageWrapper } from '../../components/layout'
import { Alert } from '../../components/common'
import { Button, Card, Input } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { useForm } from '../../hooks/useForm'

function ResetPassword() {
  const { resetPassword } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const oobCode = useMemo(() => params.get('oobCode') || '', [params])
  const form = useForm({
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
      await resetPassword({ oobCode, password: form.values.password })
      form.setSuccess('Password updated. Redirecting to login...')
      setTimeout(() => navigate('/login'), 900)
    } catch (error) {
      form.setError(error.message)
    } finally {
      form.setLoading(false)
    }
  }

  return (
    <PageWrapper
      title="Reset password"
      description="Choose a new password from the link in your reset email."
      narrow
    >
      <Card>
        {oobCode ? (
          <form className="space-y-4" onSubmit={handleSubmit}>
            <Alert variant="error">{form.error}</Alert>
            <Alert variant="success">{form.success}</Alert>
            <Input label="New password" name="password" type="password" value={form.values.password} onChange={form.handleChange} required />
            <Input label="Confirm password" name="confirmPassword" type="password" value={form.values.confirmPassword} onChange={form.handleChange} required />
            <Button type="submit" className="w-full" loading={form.loading}>
              Update password
            </Button>
          </form>
        ) : (
          <div className="space-y-4">
            <Alert variant="info">
              Open the reset link in your email. That link brings you here to choose a new password.
            </Alert>
            <Button to="/forgot-password" className="w-full">
              Send a reset email
            </Button>
          </div>
        )}
        <p className="mt-6 text-center text-sm text-text-secondary">
          <Link to="/login" className="text-primary hover:underline">
            Back to login
          </Link>
        </p>
      </Card>
    </PageWrapper>
  )
}

export default ResetPassword
