import { useState } from 'react'
import { Mail, MapPin } from 'lucide-react'
import { PageWrapper } from '../../components/layout'
import { Alert } from '../../components/common'
import { Button, Card, Input } from '../../components/ui'
import { post } from '../../utils/api'

const contactDetails = [
  { icon: Mail, label: 'Email', value: 'hello@vaahay.com' },
  { icon: MapPin, label: 'Studio', value: 'Online marketplace' },
]

function Contact() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setSuccess('')
    setLoading(true)
    try {
      const result = await post('/contact', { name, email, message })
      setSuccess(result.message || 'Message sent.')
      setName('')
      setEmail('')
      setMessage('')
    } catch (err) {
      setError(err.message || 'Could not send your message.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <PageWrapper
      title="Contact"
      description="Send a message to the VAAHAY team. We reply by email."
    >
      <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
        <div className="space-y-4">
          {contactDetails.map(({ icon: Icon, label, value }) => (
            <Card key={label} className="flex items-start gap-4">
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-primary/8 text-primary">
                <Icon className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-medium text-text-primary">{label}</p>
                <p className="mt-1 text-sm text-text-secondary">{value}</p>
              </div>
            </Card>
          ))}
        </div>

        <Card>
          <form className="space-y-4" onSubmit={handleSubmit}>
            <Alert variant="error">{error}</Alert>
            <Alert variant="success">{success}</Alert>
            <Input label="Name" name="name" value={name} onChange={(event) => setName(event.target.value)} required />
            <Input label="Email" name="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
            <div className="flex flex-col gap-1.5">
              <label htmlFor="message" className="text-sm font-medium text-text-primary">
                Message
              </label>
              <textarea
                id="message"
                name="message"
                rows={5}
                required
                minLength={10}
                maxLength={2000}
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                placeholder="How can we help?"
                className="w-full rounded-lg border border-secondary/70 bg-white px-4 py-2.5 text-sm text-text-primary placeholder:text-text-secondary/60 transition-all duration-200 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
              />
            </div>
            <Button type="submit" variant="secondary" loading={loading}>
              Send Message
            </Button>
          </form>
        </Card>
      </div>
    </PageWrapper>
  )
}

export default Contact
