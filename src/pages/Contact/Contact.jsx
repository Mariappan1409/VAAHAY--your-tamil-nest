import { Mail, MapPin, Phone } from 'lucide-react'
import { PageWrapper } from '../../components/layout'
import { Button, Card, Input } from '../../components/ui'

const contactDetails = [
  { icon: Mail, label: 'Email', value: 'hello@vaahay.com' },
  { icon: Phone, label: 'Phone', value: '+1 (000) 000-0000' },
  { icon: MapPin, label: 'Studio', value: 'Global · Online First' },
]

function Contact() {
  return (
    <PageWrapper
      title="Contact"
      description="Reach the VAAHAY team. This form is a UI placeholder and does not submit data."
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
          <form
            className="space-y-4"
            onSubmit={(event) => event.preventDefault()}
          >
            <Input label="Name" name="name" placeholder="Your name" />
            <Input
              label="Email"
              name="email"
              type="email"
              placeholder="you@example.com"
            />
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="message"
                className="text-sm font-medium text-text-primary"
              >
                Message
              </label>
              <textarea
                id="message"
                name="message"
                rows={5}
                placeholder="How can we help?"
                className="w-full rounded-lg border border-secondary/70 bg-white px-4 py-2.5 text-sm text-text-primary placeholder:text-text-secondary/60 transition-all duration-200 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
              />
            </div>
            <Button type="submit" variant="secondary">
              Send Message
            </Button>
          </form>
        </Card>
      </div>
    </PageWrapper>
  )
}

export default Contact
