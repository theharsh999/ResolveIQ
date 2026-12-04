import { useNavigate } from 'react-router-dom'
import { CaseTable } from '@/components/cases/CaseTable'
import { ActivityList } from '@/components/common/ActivityList'
import { KpiCards } from '@/components/dashboard/KpiCards'
import { PerformanceChart } from '@/components/dashboard/PerformanceChart'
import { RecoveryPipeline } from '@/components/dashboard/RecoveryPipeline'
import { RiskChart } from '@/components/dashboard/RiskChart'
import { activity } from '@/data/demo'
import { useRecoveryDemo } from '@/hooks/useRecoveryDemo'
import { relative } from '@/utils/format'
import { muted } from '@/utils/styles'

export function Overview() {
  const navigate = useNavigate()
  const { range, setRange, rows, entries } = useRecoveryDemo()

  const recentEvents = [
    ...Object.entries(entries)
      .flatMap(([id, records]) =>
        records.slice(0, 1).map(([name]) => [
          name,
          `${rows.find((c) => c.id === id)?.name} · This session`,
        ]),
      )
      .slice(0, 3),
    ...activity,
  ]

  return (
    <>
      <KpiCards />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]">
        <PerformanceChart range={range} setRange={setRange} />
        <RiskChart />
      </div>
      <RecoveryPipeline />
      <CaseTable
        title="Recent Recovery Cases"
        rows={rows}
        open={(c) => navigate(`/manager/cases/${c.id}`)}
        all={() => navigate('/manager/cases')}
      />
      <ActivityList events={recentEvents} />
      <p className={muted}>
        Last updated: {relative(0)} · Fictional demo figures, not verified business results.
      </p>
    </>
  )
}

