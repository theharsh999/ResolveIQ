import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CaseTable } from '@/components/cases/CaseTable'
import { useRecoveryDemo } from '@/hooks/useRecoveryDemo'
import { button, primary } from '@/utils/styles'

const agentTabs = [
  'Assigned cases',
  'Today’s follow-ups',
  'Pending visits',
  'Overdue follow-ups',
  'Completed cases',
]

export function AgentAllocation() {
  const navigate = useNavigate()
  const { rows, openAction } = useRecoveryDemo()
  const [agentFilter, setAgentFilter] = useState('Assigned cases')

  const filteredRows =
    agentFilter === 'Assigned cases'
      ? rows
      : rows.filter((c) =>
          agentFilter === 'Today’s follow-ups'
            ? c.next.startsWith('Today')
            : agentFilter === 'Pending visits'
              ? c.status === 'Contacted'
              : agentFilter === 'Overdue follow-ups'
                ? c.dpd > 20
                : false,
        )

  const countFor = (label: string) => {
    if (label === 'Assigned cases') return rows.length
    if (label === 'Today’s follow-ups') return rows.filter((c) => c.next.startsWith('Today')).length
    if (label === 'Pending visits') return rows.filter((c) => c.status === 'Contacted').length
    if (label === 'Overdue follow-ups') return rows.filter((c) => c.dpd > 20).length
    return 0
  }

  return (
    <>
      <div className="flex flex-wrap gap-2">
        {agentTabs.map((a) => (
          <button
            key={a}
            aria-pressed={agentFilter === a}
            className={a === agentFilter ? primary : button}
            onClick={() => setAgentFilter(a)}
          >
            {a} · {countFor(a)}
          </button>
        ))}
      </div>
      <CaseTable
        key="Agent Allocation"
        title="Recovery Cases"
        rows={filteredRows}
        open={(c) => navigate(`/manager/cases/${c.id}`)}
        mode="Agent Allocation"
        action={openAction}
      />
    </>
  )
}

