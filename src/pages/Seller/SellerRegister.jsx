import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { PageWrapper } from '../../components/layout'
import { Alert } from '../../components/common'
import { AuthOrDivider, GoogleSignInButton } from '../../components/auth/GoogleSignInButton'
import { Button, Card, Input } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { useForm } from '../../hooks/useForm'

function SellerRegister() {
  const { loginWithGoogle, logout, registerCustomer } = useAuth()
  const navigate = useNavigate()
  const [googleLoading, setGoogleLoading] = useState(false)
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
      const session = await registerCustomer({
        name: form.values.name,
        email: form.values.email,
        password: form.values.password,
        phone: form.values.phone,
      })
      if (session.role === 'vendor') {
        const status = (session.sellerStatus || 'PENDING').toUpperCase()
        navigate(status === 'APPROVED' ? '/vendor' : '/seller/status')
        return
      }
      navigate('/seller/business-details', {
        state: {
          account: {
            name: form.values.name,
            email: form.values.email,
            phone: form.values.phone,
          },
        },
      })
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
      if (session.role === 'super_admin') {
        await logout()
        throw new Error('Super Admin accounts cannot register as sellers.')
      }
      if (session.role === 'vendor') {
        const status = (session.sellerStatus || 'PENDING').toUpperCase()
        navigate(status === 'APPROVED' ? '/vendor' : '/seller/status')
        return
      }
      navigate('/seller/business-details', {
        state: {
          account: {
            name: session.name || '',
            email: session.email || '',
            phone: session.phone || '',
            google: true,
          },
        },
      })
    } catch (error) {
      if (error?.code === 'auth/redirect-started') return
      form.setError(error.message)
    } finally {
      setGoogleLoading(false)
    }
  }

  return (
    <PageWrapper
      title="Seller registration"
      description="Step 1 of 3 — create your seller account credentials."
      narrow
    >
      <Card>
        <div className="space-y-4">
          <Alert variant="error">{form.error}</Alert>
          <GoogleSignInButton onClick={handleGoogle} loading={googleLoading} />
          <AuthOrDivider />
        </div>
        <form className="mt-4 space-y-4" onSubmit={handleSubmit}>
          <Input label="Full name" name="name" value={form.values.name} onChange={form.handleChange} required />
          <Input label="Email" name="email" type="email" value={form.values.email} onChange={form.handleChange} required />
          <Input label="Phone" name="phone" value={form.values.phone} onChange={form.handleChange} required />
          <Input label="Password" name="password" type="password" value={form.values.password} onChange={form.handleChange} required />
          <Input label="Confirm password" name="confirmPassword" type="password" value={form.values.confirmPassword} onChange={form.handleChange} required />
          <Button type="submit" className="w-full" loading={form.loading}>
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
