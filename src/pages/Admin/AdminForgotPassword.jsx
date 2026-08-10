import { Link } from 'react-router-dom'
import { PageWrapper } from '../../components/layout'
import { Alert } from '../../components/common'
import { Button, Card, Input } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { useForm } from '../../hooks/useForm'

function AdminForgotPassword() {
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
      title="Admin password recovery"
      description="Reset access for the super admin account."
      narrow
    >
      <Card>
        <form className="space-y-4" onSubmit={handleSubmit}>
          <Alert variant="error">{form.error}</Alert>
          <Alert variant="success">{form.success}</Alert>
          <Input label="Admin email" name="email" type="email" value={form.values.email} onChange={form.handleChange} required />
          <Button type="submit" variant="secondary" className="w-full" loading={form.loading}>
            Send reset instructions
          </Button>
        </form>
        <p className="mt-6 text-center text-sm">
          <Link to="/admin/login" className="text-primary hover:underline">
            Back to admin login
          </Link>
        </p>
      </Card>
    </PageWrapper>
  )
}

export default AdminForgotPassword
