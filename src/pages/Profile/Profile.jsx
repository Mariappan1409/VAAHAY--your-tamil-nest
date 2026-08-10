import { Link } from 'react-router-dom'
import { Bell, MapPin, Package, UserRound } from 'lucide-react'
import { PageWrapper } from '../../components/layout'
import { Alert } from '../../components/common'
import { Button, Card, Input } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { useForm } from '../../hooks/useForm'

function Profile() {
  const { user, updateProfile, logout } = useAuth()
  const form = useForm({
    name: user?.name || '',
    email: user?.email || '',
    phone: user?.phone || '',
  })

  async function handleSubmit(event) {
    event.preventDefault()
    form.setError('')
    form.setSuccess('')
    form.setLoading(true)
    try {
      await updateProfile({
        name: form.values.name,
        phone: form.values.phone,
      })
      form.setSuccess('Profile updated successfully.')
    } catch (error) {
      form.setError(error.message)
    } finally {
      form.setLoading(false)
    }
  }

  return (
    <PageWrapper
      title="Your profile"
      description="Manage your personal details and customer account shortcuts."
    >
      <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        <Card>
          <form className="space-y-4" onSubmit={handleSubmit}>
            <Alert variant="error">{form.error}</Alert>
            <Alert variant="success">{form.success}</Alert>
            <Input label="Full name" name="name" value={form.values.name} onChange={form.handleChange} required />
            <Input label="Email" name="email" value={form.values.email} disabled />
            <Input label="Phone" name="phone" value={form.values.phone} onChange={form.handleChange} />
            <div className="flex flex-wrap gap-3">
              <Button type="submit" loading={form.loading}>
                Save changes
              </Button>
              <Button type="button" variant="outline" onClick={logout}>
                Logout
              </Button>
            </div>
          </form>
        </Card>

        <div className="space-y-4">
          {[
            { to: '/orders', label: 'Order history', icon: Package },
            { to: '/addresses', label: 'Address book', icon: MapPin },
            { to: '/notifications', label: 'Notifications', icon: Bell },
            { to: '/wishlist', label: 'Wishlist', icon: UserRound },
          ].map(({ to, label, icon: Icon }) => (
            <Link key={to} to={to}>
              <Card className="mb-4 flex items-center gap-3">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-primary/8 text-primary">
                  <Icon className="h-4 w-4" />
                </div>
                <span className="font-medium text-text-primary">{label}</span>
              </Card>
            </Link>
          ))}
        </div>
      </div>
    </PageWrapper>
  )
}

export default Profile
