import { useState } from 'react'
import { Button, Card, Input } from '../../components/ui'

const tabs = [
  'General',
  'Marketplace',
  'Commission',
  'Payments',
  'Shipping',
  'Tax',
  'Countries',
  'Notifications',
  'Email',
  'Security',
]

function Settings() {
  const [tab, setTab] = useState('General')

  return (
    <div className="space-y-4">
      <div className="scroll-rail gap-2 lg:flex lg:flex-wrap lg:overflow-visible">
        {tabs.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setTab(item)}
            className={`min-h-11 shrink-0 rounded-lg px-4 text-sm font-medium ${
              tab === item
                ? 'bg-primary text-white'
                : 'bg-white text-text-secondary hover:text-primary'
            }`}
          >
            {item}
          </button>
        ))}
      </div>

      <Card className="space-y-4 p-5" hover={false}>
        <h2 className="font-heading text-2xl">{tab} settings</h2>
        <p className="text-sm text-text-secondary">
          UI placeholders for {tab.toLowerCase()} configuration. No backend save.
        </p>

        {tab === 'General' && (
          <>
            <Input label="Marketplace name" defaultValue="VAAHAY" />
            <Input label="Support email" defaultValue="support@vaahay.com" />
            <Input label="Default currency" defaultValue="INR" />
          </>
        )}

        {tab === 'Commission' && (
          <>
            <Input label="Default commission %" defaultValue="10" />
            <Input label="Wellness category %" defaultValue="12" />
            <Input label="Heritage category %" defaultValue="8" />
          </>
        )}

        {tab === 'Countries' && (
          <div className="grid gap-2 sm:grid-cols-2">
            {['India', 'USA', 'Malaysia', 'Singapore', 'Sri Lanka', 'Other'].map(
              (country) => (
                <label
                  key={country}
                  className="flex min-h-11 items-center gap-2 rounded-lg border border-secondary/40 px-3 text-sm"
                >
                  <input type="checkbox" defaultChecked className="accent-primary" />
                  {country}
                </label>
              ),
            )}
          </div>
        )}

        {!['General', 'Commission', 'Countries'].includes(tab) && (
          <div className="rounded-lg bg-background px-4 py-8 text-sm text-text-secondary">
            Configure {tab.toLowerCase()} options here in a later integration phase.
          </div>
        )}

        <Button className="min-h-11">Save changes</Button>
      </Card>
    </div>
  )
}

export default Settings
