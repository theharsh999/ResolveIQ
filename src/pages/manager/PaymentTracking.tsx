import { useNavigate } from 'react-router-dom'
import { CaseTable } from '@/components/cases/CaseTable'
import { ActivityList } from '@/components/common/ActivityList'
import { useRecoveryDemo } from '@/hooks/useRecoveryDemo'
import { money } from '@/utils/format'

export function PaymentTracking() {
  const navigate = useNavigate()
  const { rows, entries } = useRecoveryDemo()

  const promiseRows = rows.filter(
    (c) =>
      c.status === 'Promise to Pay' ||
      entries[c.id]?.some(([name]) => name.startsWith('Record Payment Promise:')),
  )

  return (
    <>
      <ActivityList
        title="Sample Payment Ledger"
        events={[
          [`${money(12500)} · Sample payment entry`, 'LN-2026-1042 · No funds processed'],
          [`${money(22500)} · Payment promise`, 'LN-2026-1088 · Awaiting confirmation'],
        ]}
      />
      <CaseTable
        title="Cases With Payment Promises"
        rows={promiseRows}
        open={(c) => navigate(`/manager/cases/${c.id}`)}
      />
    </>
  )
}

