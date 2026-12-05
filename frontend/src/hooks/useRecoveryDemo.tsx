import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'
import { alertTypes, cases } from '@/data/demo'
import type { DialogState, RecoveryCase } from '@/types/recovery'

interface RecoveryDemoContextValue {
  range: string
  setRange: (value: string) => void
  notice: string
  setNotice: (value: string) => void
  unread: boolean
  setUnread: (value: boolean) => void
  dialog: DialogState | undefined
  setDialog: (value: DialogState | undefined) => void
  openAction: (c: RecoveryCase, type: string) => void
  openAlertReview: (alertIndex: number, c: RecoveryCase) => void
  entries: Record<string, string[][]>
  followups: Record<string, string>
  reviewed: number[]
  rows: RecoveryCase[]
  submitDialog: (note: string, date?: string) => void
  exportReport: () => void
}

const RecoveryDemoContext = createContext<RecoveryDemoContextValue | null>(null)

export function RecoveryDemoProvider({ children }: { children: ReactNode }) {
  const [range, setRange] = useState('Last 30 Days')
  const [notice, setNotice] = useState('')
  const [unread, setUnread] = useState(true)
  const [dialog, setDialog] = useState<DialogState>()
  const [entries, setEntries] = useState<Record<string, string[][]>>({})
  const [followups, setFollowups] = useState<Record<string, string>>({})
  const [reviewed, setReviewed] = useState<number[]>([])

  const rows = useMemo(
    () => cases.map((c) => ({ ...c, next: followups[c.id] || c.next })),
    [followups],
  )

  const openAction = (c: RecoveryCase, type: string) => {
    setDialog({ type, c })
  }

  const openAlertReview = (alertIndex: number, c: RecoveryCase) => {
    setDialog({ type: 'Review Alert', alert: alertIndex, c })
  }

  const submitDialog = (note: string, date?: string) => {
    if (!dialog) return

    if (dialog.alert !== undefined) {
      const index = dialog.alert
      setReviewed((prev) => [...new Set([...prev, index])])
    } else if (dialog.c) {
      const c = dialog.c
      setEntries((prev) => ({
        ...prev,
        [c.id]: [
          [`${dialog.type}: ${note}`, `Aarav Mehta · ${date || 'This session'}`],
          ...(prev[c.id] || []),
        ],
      }))

      if (date) {
        setFollowups((prev) => ({
          ...prev,
          [c.id]: new Date(date).toLocaleString('en-IN', {
            dateStyle: 'medium',
            timeStyle: 'short',
          }),
        }))
      }
    }

    setNotice(
      `${dialog.alert !== undefined ? 'Alert marked resolved' : 'Case activity saved'} for this demo session.`,
    )
    setDialog(undefined)
  }

  const exportReport = () => {
    const csvRows = [
      'Demo data,Borrower,Loan ID,Outstanding,DPD,Risk,Agent,Status\n',
      ...rows.map(
        (c) => `Sample,${c.name},${c.id},${c.amount},${c.dpd},${c.risk},${c.agent},${c.status}\n`,
      ),
    ]
    const url = URL.createObjectURL(new Blob(csvRows, { type: 'text/csv' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'resolveiq-demo-cases.csv'
    a.click()
    URL.revokeObjectURL(url)
    setNotice('Demo case report exported.')
  }

  return (
    <RecoveryDemoContext.Provider
      value={{
        range,
        setRange,
        notice,
        setNotice,
        unread,
        setUnread,
        dialog,
        setDialog,
        openAction,
        openAlertReview,
        entries,
        followups,
        reviewed,
        rows,
        submitDialog,
        exportReport,
      }}
    >
      {children}
    </RecoveryDemoContext.Provider>
  )
}

export function useRecoveryDemo() {
  const ctx = useContext(RecoveryDemoContext)
  if (!ctx) {
    throw new Error('useRecoveryDemo must be used within a RecoveryDemoProvider')
  }
  return ctx
}

export { alertTypes }

