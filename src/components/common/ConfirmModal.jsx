import { AlertTriangle, X } from 'lucide-react'
import Button from '../ui/Button'
import { cn } from '../../utils/cn'

function ConfirmModal({
  open = false,
  title = 'Confirm action',
  message = 'Are you sure you want to continue?',
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger',
  loading = false,
  onConfirm,
  onClose,
  onCancel,
}) {
  if (!open) return null

  const handleClose = onClose || onCancel

  async function handleConfirmClick() {
    if (loading) return
    await onConfirm?.()
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-text-primary/40 p-4 sm:items-center">
      <button
        type="button"
        className="absolute inset-0 cursor-default"
        aria-label="Close dialog backdrop"
        onClick={handleClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        className="relative z-10 w-full max-w-md rounded-xl bg-white p-5 shadow-card sm:p-6"
      >
        <div className="flex items-start gap-3">
          <div
            className={cn(
              'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg',
              tone === 'danger' ? 'bg-error/10 text-error' : 'bg-accent/15 text-accent',
            )}
          >
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 id="confirm-title" className="font-heading text-xl text-text-primary">
              {title}
            </h2>
            <p className="mt-2 text-sm text-text-secondary">{message}</p>
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={handleClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-text-secondary hover:bg-background"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" className="min-h-11" disabled={loading} onClick={handleClose}>
            {cancelLabel}
          </Button>
          <Button
            loading={loading}
            className={cn(
              'min-h-11',
              tone === 'danger' && '!bg-error hover:!bg-error/90',
            )}
            onClick={handleConfirmClick}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  )
}

export default ConfirmModal
