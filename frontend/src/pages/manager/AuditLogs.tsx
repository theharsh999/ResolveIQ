import { ActivityList } from '@/components/common/ActivityList'
import { alertTypes, cases } from '@/data/demo'
import { useRecoveryDemo } from '@/hooks/useRecoveryDemo'
import { relative } from '@/utils/format'

export function AuditLogs() {
  const { reviewed } = useRecoveryDemo()

  const auditEvents = [
    ...reviewed.map((i) => [
      `Alert reviewed: ${alertTypes[i]}`,
      `Aarav Mehta · ${cases[i].id} · This session`,
    ]),
    ['Sample compliance check completed', `System · ${relative(0)}`],
    ['Case allocation recorded', 'Priya Shah · Demo record'],
  ]

  return <ActivityList title="Audit Trail" events={auditEvents} />
}

