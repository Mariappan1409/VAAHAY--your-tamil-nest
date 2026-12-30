import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { PageWrapper } from '../../components/layout'
import { Alert } from '../../components/common'
import { AuthOrDivider, GoogleSignInButton } from '../../components/auth/GoogleSignInButton'
import { Button, Card, Input } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { useForm } from '../../hooks/useForm'

function SellerLogin() {
  const { login, loginWithGoogle, logout } = useAuth()
  const navigate = useNavigate()
  const form = useForm({ email: '', password: '' })
  const [googleLoading, setGoogleLoading] = useState(false)

  async function acceptSeller(session) {
    if (session.role !== 'vendor') {
      await logout()
      throw new Error('This account is not a seller. Sign-in does not grant seller access.')
    }
    const status = (session.sellerStatus || session.vendor_status || 'PENDING').toUpperCase()
    navigate(status === 'APPROVED' ? '/vendor' : '/seller/status')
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
      await acceptSeller(session)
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
      await acceptSeller(session)
    } catch (error) {
      if (error?.code === 'auth/redirect-started') return
      form.setError(error.message)
    } finally {
      setGoogleLoading(false)
    }
  }

  return (
    <PageWrapper
      title="Seller login"
      description="Access your vendor panel and manage your VAAHAY store."
      narrow
    >
      <Card>
        <div className="space-y-4">
          <Alert variant="error">{form.error}</Alert>
          <GoogleSignInButton onClick={handleGoogle} loading={googleLoading} disabled={form.loading} />
          <AuthOrDivider />
        </div>
        <form className="mt-4 space-y-4" onSubmit={handleSubmit}>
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
      </Card>
    </PageWrapper>
  )
}

export default SellerLogin
