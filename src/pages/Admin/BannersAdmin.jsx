import { useState } from 'react'
import { Button, Card, Input } from '../../components/ui'
import { AdminTable, ConfirmModal, StatusBadge } from '../../components/common'
import { banners as bannerData } from '../../data/admin'

function BannersAdmin() {
  const [rows, setRows] = useState(bannerData)
  const [title, setTitle] = useState('')
  const [confirm, setConfirm] = useState(null)

  function addBanner() {
    if (!title.trim()) return
    setRows((prev) => [
      {
        id: `bn-${Date.now()}`,
        title: title.trim(),
        placement: 'Homepage Hero',
        start: '2026-08-10',
        end: '2026-09-10',
        status: 'active',
      },
      ...prev,
    ])
    setTitle('')
  }

  return (
    <div className="space-y-4">
      <Card className="p-4" hover={false}>
        <h2 className="font-heading text-xl">Homepage banner management</h2>
        <p className="mt-1 text-sm text-text-secondary">
          Manage marketplace hero and promotional banners. Image upload is UI-only.
        </p>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Banner title"
            containerClassName="flex-1"
          />
          <Button className="min-h-11" onClick={addBanner}>
            Add Banner
          </Button>
        </div>
      </Card>

      <AdminTable
        rows={rows}
        emptyMessage="No banners configured."
        columns={[
          {
            key: 'banner',
            label: 'Banner',
            render: (r) => (
              <div className="flex items-center gap-3">
                <div className="placeholder-media h-12 w-20 shrink-0 rounded-md text-[10px]">
                  Img
                </div>
                <span className="font-medium">{r.title}</span>
              </div>
            ),
          },
          { key: 'placement', label: 'Placement' },
          { key: 'start', label: 'Start' },
          { key: 'end', label: 'End' },
          { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
          {
            key: 'actions',
            label: 'Actions',
            render: (r) => (
              <div className="flex flex-wrap gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setRows((prev) =>
                      prev.map((b) =>
                        b.id === r.id
                          ? {
                              ...b,
                              status: b.status === 'active' ? 'disabled' : 'active',
                            }
                          : b,
                      ),
                    )
                  }
                >
                  {r.status === 'active' ? 'Disable' : 'Enable'}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    setConfirm({
                      title: 'Delete banner',
                      message: `Delete “${r.title}”?`,
                      action: () =>
                        setRows((prev) => prev.filter((b) => b.id !== r.id)),
                    })
                  }
                >
                  Delete
                </Button>
              </div>
            ),
          },
        ]}
        renderMobile={(r) => (
          <Card className="p-3" hover={false}>
            <div className="flex justify-between gap-2">
              <p className="font-medium">{r.title}</p>
              <StatusBadge status={r.status} />
            </div>
            <p className="mt-1 text-xs text-text-secondary">{r.placement}</p>
          </Card>
        )}
      />

      <ConfirmModal
        open={Boolean(confirm)}
        title={confirm?.title}
        message={confirm?.message}
        confirmLabel="Delete"
        onConfirm={confirm?.action}
        onClose={() => setConfirm(null)}
      />
    </div>
  )
}

export default BannersAdmin
