import { AlertCircle, RefreshCw } from 'lucide-react'
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { Heading } from '@/components/common/Heading'
import { riskColors, riskShares, risks } from '@/data/demo'
import type { RiskDistributionData } from '@/types/api'
import { button, muted, panel } from '@/utils/styles'

const levelColorMap: Record<string, string> = {
  low: '#129988',
  medium: '#69a1ed',
  high: '#eab65c',
  critical: '#dd777a',
}

export function RiskChart({
  data,
  loading = false,
  error = null,
  onRetry,
  live = false,
}: {
  data?: RiskDistributionData | null
  loading?: boolean
  error?: string | null
  onRetry?: () => void
  live?: boolean
}) {
  if (live && loading) {
    return (
      <section className={`${panel} min-w-0 animate-pulse p-5`}>
        <Heading title="Borrower Risk Distribution" description="Risk breakdown across active cases" />
        <div className="mx-auto mt-6 size-40 rounded-full bg-slate-200" />
        <div className="mt-6 grid grid-cols-2 gap-3">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="h-4 rounded bg-slate-100" />
          ))}
        </div>
      </section>
    )
  }

  if (live && error) {
    return (
      <section className={`${panel} flex min-w-0 flex-col justify-between gap-3 p-5`}>
        <Heading title="Borrower Risk Distribution" description="Risk breakdown across active cases" />
        <div role="alert" className="flex items-start gap-2 rounded-lg bg-[#fce9ea] p-3 text-sm text-[#a32840]">
          <AlertCircle size={17} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
        {onRetry && (
          <button className={`${button} self-start`} onClick={onRetry}>
            <RefreshCw size={15} /> Retry
          </button>
        )}
      </section>
    )
  }

  if (live) {
    const items = data?.distribution || []
    const total = data?.total ?? 0

    if (!total) {
      return (
        <section className={`${panel} min-w-0 p-5`}>
          <Heading title="Borrower Risk Distribution" description="Risk breakdown across active cases" />
          <div className="grid h-[210px] place-items-center text-center">
            <p className={muted}>No active recovery cases found to calculate risk distribution.</p>
          </div>
        </section>
      )
    }

    const chartItems = items.map((item) => ({
      name: item.name,
      value: item.percentage,
      color: levelColorMap[item.level] || '#69a1ed',
    }))

    return (
      <section className={`${panel} min-w-0 p-5`}>
        <Heading title="Borrower Risk Distribution" description="Risk breakdown across active cases" />
        <div className="relative mx-auto mt-2 h-[160px] max-w-[230px]">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={chartItems}
                dataKey="value"
                innerRadius={53}
                outerRadius={76}
                startAngle={90}
                endAngle={-270}
                paddingAngle={3}
                stroke="none"
                isAnimationActive={false}
              >
                {chartItems.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip formatter={(v) => `${v}%`} />
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
            <strong className="text-[26px] tracking-tight">{total.toLocaleString('en-IN')}</strong>
            <span className={muted}>Total cases</span>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
          {items.map((item) => (
            <div className="flex items-center gap-2" key={item.level}>
              <i
                className="size-2.5 shrink-0 rounded-full"
                style={{ background: levelColorMap[item.level] || '#69a1ed' }}
              />
              <span className={muted}>{item.name}</span>
              <b className="ml-auto">{item.percentage}%</b>
            </div>
          ))}
        </div>
      </section>
    )
  }

  return (
    <section className={`${panel} min-w-0 p-5`}>
      <Heading
        title="Borrower Risk Distribution"
        description="Risk breakdown across active cases"
      />
      <div className="relative mx-auto mt-2 h-[160px] max-w-[230px]">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={risks.map((name, i) => ({ name: `${name} Risk`, value: riskShares[i] }))}
              dataKey="value"
              innerRadius={53}
              outerRadius={76}
              startAngle={90}
              endAngle={-270}
              paddingAngle={3}
              stroke="none"
              isAnimationActive={false}
            >
              {riskColors.map((c) => (
                <Cell key={c} fill={c} />
              ))}
            </Pie>
            <Tooltip formatter={(v) => `${v}%`} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
          <strong className="text-[26px] tracking-tight">1,284</strong>
          <span className={muted}>Total cases</span>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
        {risks.map((risk, i) => (
          <div className="flex items-center gap-2" key={risk}>
            <i className="size-2.5 shrink-0 rounded-full" style={{ background: riskColors[i] }} />
            <span className={muted}>{risk} Risk</span>
            <b className="ml-auto">{riskShares[i]}%</b>
          </div>
        ))}
      </div>
    </section>
  )
}
