import { useState } from 'react'
import { Link } from 'react-router-dom'
import { PageWrapper } from '../../components/layout'
import { Alert } from '../../components/common'
import { Button, Card } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { getFirebaseAuth, isFirebaseConfigured } from '../../lib/firebase'

function VerifyEmail() {
  const { resendVerification, user } = useAuth()
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [loading, setLoading] = useState(false)

  const firebaseUser = isFirebaseConfigured() ? getFirebaseAuth().currentUser : null
  const googleVerified = firebaseUser?.providerData?.some((entry) => entry.providerId === 'google.com')
  const verified = Boolean(firebaseUser?.emailVerified || googleVerified)
  const email = firebaseUser?.email || user?.email || ''

  async function handleResend() {
    setError('')
    setSuccess('')
    setLoading(true)
    try {
      const result = await resendVerification()
      setSuccess(result.message)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <PageWrapper
      title="Verify your email"
      description="Email and password accounts need a verification link. Google accounts are already verified."
      narrow
    >
      <Card>
        <div className="space-y-4">
          <Alert variant="error">{error}</Alert>
          <Alert variant="success">{success}</Alert>
          {verified ? (
            <Alert variant="success">This account is already verified.</Alert>
          ) : (
            <p className="text-sm text-text-secondary">
              {email
                ? `We sent a verification link to ${email}. Open it, then continue.`
                : 'Sign in with email and password to request a verification link.'}
            </p>
          )}
          {!verified && (
            <Button type="button" className="w-full" loading={loading} onClick={handleResend}>
              Resend verification email
            </Button>
          )}
        </div>
        <p className="mt-6 text-center text-sm text-text-secondary">
          <Link to={user ? '/' : '/login'} className="text-primary hover:underline">
            {user ? 'Continue' : 'Back to login'}
          </Link>
        </p>
      </Card>
    </PageWrapper>
  )
}

export default VerifyEmail
