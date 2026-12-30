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
          {tab} settings are not saved from this screen. Commission and payment rules stay in the database and server.
        </p>

        {tab === 'General' && (
          <>
            <Input label="Marketplace name" defaultValue="VAAHAY" disabled />
            <Input label="Support email" defaultValue="support@vaahay.com" disabled />
            <Input label="Default currency" defaultValue="INR" disabled />
          </>
        )}

        {tab === 'Commission' && (
          <>
            <Input label="Default commission %" defaultValue="10" disabled />
            <Input label="Wellness category %" defaultValue="12" disabled />
            <Input label="Heritage category %" defaultValue="8" disabled />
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
                  <input type="checkbox" defaultChecked disabled className="accent-primary" />
                  {country}
                </label>
              ),
            )}
          </div>
        )}

        {!['General', 'Commission', 'Countries'].includes(tab) && (
          <div className="rounded-lg bg-background px-4 py-8 text-sm text-text-secondary">
            {tab} is not configurable from this screen.
          </div>
        )}

        <Button className="min-h-11" disabled>
          Saving is not available
        </Button>
      </Card>
    </div>
  )
}

export default Settings
