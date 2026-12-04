import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { CaseOverview } from '@/components/cases/CaseOverview'
import { ActivityList } from '@/components/common/ActivityList'
import { useRecoveryDemo } from '@/hooks/useRecoveryDemo'
import { relative } from '@/utils/format'
import { button, muted, panel, primary } from '@/utils/styles'

export function CaseDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { rows, entries, followups, openAction } = useRecoveryDemo()
  const [tab, setTab] = useState<'Overview' | 'Activity Timeline'>('Overview')

  const selected = rows.find((c) => c.id === id)

  if (!selected) {
    return (
      <section className={`${panel} space-y-3 p-5`}>
        <h2 className="text-base font-bold">Case not found</h2>
        <p className={muted}>No recovery case matching ID {id} was found in the demo dataset.</p>
        <button className={button} onClick={() => navigate('/manager/cases')}>
          Return to Recovery Cases
        </button>
      </section>
    )
  }

  const timelineEvents = [
    ...(entries[selected.id] || []),
    [
      selected.status === 'Escalated'
        ? 'Balance dispute flagged for review'
        : selected.status === 'Promise to Pay'
          ? 'Payment promise recorded'
          : selected.id.endsWith('1042')
            ? 'Borrower reported salary delay and requested an evening callback'
            : 'Borrower contact attempt logged',
      `${relative(-1)} · ${selected.agent} · Demo record`,
    ],
    ['Payment status reviewed', `${relative(-3)} · Demo record`],
    ['Case assigned', `${relative(-5)} · ${selected.agent} · Demo record`],
  ]

  return (
    <>
      <div className="flex flex-wrap gap-2" aria-label="Case sections">
        {(['Overview', 'Activity Timeline'] as const).map((x) => (
          <button
            key={x}
            aria-pressed={tab === x}
            className={tab === x ? primary : button}
            onClick={() => setTab(x)}
          >
            {x}
          </button>
        ))}
      </div>

      {tab === 'Overview' ? (
        <CaseOverview
          borrower={{ ...selected, next: followups[selected.id] || selected.next }}
          schedule={() => openAction(selected, 'Schedule Callback')}
        />
      ) : (
        <ActivityList title="Case Activity Timeline" events={timelineEvents} />
      )}
    </>
  )
}

