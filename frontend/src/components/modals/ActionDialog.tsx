import { Modal } from '@/components/common/Modal'
import { useRecoveryDemo } from '@/hooks/useRecoveryDemo'
import { alertTypes } from '@/data/demo'
import { button, field, muted, primary } from '@/utils/styles'

export function ActionDialog() {
  const { dialog, setDialog, reviewed, submitDialog } = useRecoveryDemo()

  if (!dialog) return null

  return (
    <Modal title={dialog.type} close={() => setDialog(undefined)}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          const data = new FormData(e.currentTarget)
          const note = String(data.get('note') || '')
          const date = data.get('date') ? String(data.get('date')) : undefined
          submitDialog(note, date)
        }}
      >
        <p className={muted}>
          {dialog.c?.name} · {dialog.c?.id}
        </p>
        {dialog.alert !== undefined ? (
          <p>
            Review the sample alert for <b>{alertTypes[dialog.alert]}</b>. Marking it resolved adds
            an entry to the demo audit trail.
          </p>
        ) : (
          <>
            {['Add Follow-up', 'Schedule Callback'].includes(dialog.type) && (
              <label className="grid gap-1 font-semibold">
                Date and time
                <input name="date" className={field} type="datetime-local" required />
              </label>
            )}
            <label className="grid gap-1 font-semibold">
              Notes
              <textarea
                name="note"
                placeholder="Enter a short note"
                className={`${field} py-2`}
                required
              />
            </label>
            <p className={muted}>
              Demo only. No borrower will be contacted and no payment will be processed.
            </p>
          </>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" className={button} onClick={() => setDialog(undefined)}>
            Cancel
          </button>
          <button
            className={primary}
            disabled={dialog.alert !== undefined && reviewed.includes(dialog.alert)}
          >
            {dialog.alert !== undefined
              ? reviewed.includes(dialog.alert)
                ? 'Already resolved'
                : 'Mark resolved'
              : 'Save activity'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

