import { Card, Input, Textarea, Button } from '../../components/ui'

const sections = [
  'Homepage sections',
  'Announcements',
  'About page',
  'FAQ',
  'Terms',
  'Privacy',
  'Contact information',
]

function Content() {
  return (
    <div className="space-y-4">
      <Card className="p-4" hover={false}>
        <h2 className="font-heading text-xl">Content management</h2>
        <p className="mt-1 text-sm text-text-secondary">
          Homepage, about, and policy copy are part of the application. This screen does not save changes.
        </p>
      </Card>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {sections.map((section) => (
          <Card key={section} className="p-5" hover={false}>
            <h3 className="font-heading text-xl">{section}</h3>
            <p className="mt-2 text-sm text-text-secondary">
              Manage copy, visibility, and publishing status for {section.toLowerCase()}.
            </p>
            <Button size="sm" variant="outline" className="mt-4" disabled>
              Editing is not available
            </Button>
          </Card>
        ))}
      </div>

      <Card className="space-y-3 p-5" hover={false}>
        <h3 className="font-heading text-xl">Quick announcement</h3>
        <Input label="Title" placeholder="Festival shipping notice" disabled />
        <Textarea label="Message" placeholder="Announcements are not published from this screen." disabled />
        <Button className="min-h-11" disabled>
          Publishing is not available
        </Button>
      </Card>
    </div>
  )
}

export default Content
