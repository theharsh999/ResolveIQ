import { PerformanceChart } from '@/components/dashboard/PerformanceChart'
import { RiskChart } from '@/components/dashboard/RiskChart'
import { useRecoveryDemo } from '@/hooks/useRecoveryDemo'

export function Analytics() {
  const { range, setRange } = useRecoveryDemo()

  return (
    <div className="grid gap-4 xl:grid-cols-[1.75fr_1fr]">
      <PerformanceChart range={range} setRange={setRange} />
      <RiskChart />
    </div>
  )
}

