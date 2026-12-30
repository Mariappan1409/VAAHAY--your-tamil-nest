import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { PageWrapper } from '../../components/layout'
import { Alert } from '../../components/common'
import { AuthOrDivider, GoogleSignInButton } from '../../components/auth/GoogleSignInButton'
import { Button, Card, Input } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { useForm } from '../../hooks/useForm'

function AdminLogin() {
  const { login, loginWithGoogle, logout } = useAuth()
  const navigate = useNavigate()
  const form = useForm({ email: '', password: '' })
  const [googleLoading, setGoogleLoading] = useState(false)

  async function acceptAdmin(session) {
    if (session.role !== 'super_admin') {
      await logout()
      throw new Error('This account is not a Super Admin. Sign-in does not grant admin access.')
    }
    navigate('/admin')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    form.setError('')
    form.setLoading(true)
    try {
      const session = await login({
        email: form.values.email,
        password: form.values.password,
      })
      await acceptAdmin(session)
    } catch (error) {
      form.setError(error.message)
    } finally {
      form.setLoading(false)
    }
  }

  async function handleGoogle() {
    form.setError('')
    setGoogleLoading(true)
    try {
      const session = await loginWithGoogle()
      await acceptAdmin(session)
    } catch (error) {
      if (error?.code === 'auth/redirect-started') return
      form.setError(error.message)
    } finally {
      setGoogleLoading(false)
    }
  }

  return (
    <PageWrapper
      title="Admin secure login"
      description="Restricted access for VAAHAY super administrators."
      narrow
    >
      <Card>
        <div className="space-y-4">
          <Alert variant="error">{form.error}</Alert>
          <GoogleSignInButton onClick={handleGoogle} loading={googleLoading} disabled={form.loading} />
          <AuthOrDivider />
        </div>
        <form className="mt-4 space-y-4" onSubmit={handleSubmit}>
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
      </Card>
    </PageWrapper>
  )
}

export default AdminLogin
