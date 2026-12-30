import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { PageWrapper } from '../../components/layout'
import { Alert } from '../../components/common'
import { AuthOrDivider, GoogleSignInButton } from '../../components/auth/GoogleSignInButton'
import { Button, Card, Input } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { useForm } from '../../hooks/useForm'

function Login() {
 const { login, loginWithGoogle, authError } = useAuth()
 const navigate = useNavigate()
 const location = useLocation()
 const from = location.state?.from || '/'
 const authMessage = location.state?.authMessage || ''
 const form = useForm({ email: '', password: '' })
 const [googleLoading, setGoogleLoading] = useState(false)

 function goAfterLogin(session) {
 const role = String(session?.role || 'customer').toLowerCase()
 if (role === 'super_admin') {
 navigate('/admin', { replace: true })
 } else if (role === 'vendor') {
 const status = (session.sellerStatus || 'PENDING').toUpperCase()
 navigate(status === 'APPROVED' ? '/vendor' : '/seller/status', { replace: true })
 } else {
 const dest =
 from && from !== '/' && !from.startsWith('/admin') && !from.startsWith('/vendor') && !from.startsWith('/seller')
 ? from
 : '/'
 navigate(dest, { replace: true })
 }
 }

 async function handleGoogle() {
 form.setError('')
 setGoogleLoading(true)
 try {
 const session = await loginWithGoogle()
 goAfterLogin(session)
 } catch (error) {
 if (error?.code === 'auth/redirect-started') return
 form.setError(error.message)
 } finally {
 setGoogleLoading(false)
 }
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
 goAfterLogin(session)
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
 <div className="space-y-4">
 <Alert variant="error">{form.error || authError}</Alert>
 {authMessage ? <Alert variant="info">{authMessage}</Alert> : null}
 <GoogleSignInButton onClick={handleGoogle} loading={googleLoading} disabled={form.loading} />
 <AuthOrDivider />
 </div>
 <form className="mt-4 space-y-4" onSubmit={handleSubmit}>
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
 </Card>
 </PageWrapper>
 )
}

export default Login
