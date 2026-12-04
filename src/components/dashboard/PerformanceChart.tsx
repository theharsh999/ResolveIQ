import { AlertCircle, RefreshCw } from 'lucide-react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Heading } from '@/components/common/Heading'
import { RangeSelect } from '@/components/common/RangeSelect'
import { performanceAmounts } from '@/data/demo'
import type { RecoveryPerformanceData } from '@/types/api'
import { formatCompactINR, relative } from '@/utils/format'
import { button, muted, panel } from '@/utils/styles'

function formatShortDate(isoDate: string): string {
  const parsed = new Date(`${isoDate}T00:00:00`)
  if (Number.isNaN(parsed.getTime())) return isoDate
  return parsed.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })
}

export function PerformanceChart({
  range,
  setRange,
  data: liveData,
  loading = false,
  error = null,
  onRetry,
  live = false,
}: {
  range: string
  setRange: (s: string) => void
  data?: RecoveryPerformanceData | null
  loading?: boolean
  error?: string | null
  onRetry?: () => void
  live?: boolean
}) {
  if (live) {
    const series = (liveData?.series || []).map((point) => ({
      date: formatShortDate(point.date),
      outstanding: Number(point.outstanding || 0),
      recovered: Number(point.recovered || 0),
    }))

    return (
      <section className={`${panel} min-w-0 p-5`}>
        <Heading title="Recovery Performance" description="Recovered vs. outstanding balance">
          <RangeSelect value={range} onChange={setRange} />
        </Heading>

        {loading ? (
          <div className="mt-4 h-[230px] animate-pulse rounded-lg bg-slate-100" />
        ) : error ? (
          <div className="mt-4 flex flex-col gap-3">
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg bg-[#fce9ea] p-3 text-sm text-[#a32840]"
            >
              <AlertCircle size={17} className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
            {onRetry && (
              <button className={`${button} self-start`} onClick={onRetry}>
                <RefreshCw size={15} /> Retry
              </button>
            )}
          </div>
        ) : series.length === 0 ? (
          <div className="mt-4 grid h-[220px] place-items-center rounded-lg border border-dashed border-[#dce3eb] p-4 text-center">
            <p className={muted}>No recovery performance records found for {range.toLowerCase()}.</p>
          </div>
        ) : (
          <>
            <div className="mt-4 flex flex-wrap gap-4 text-sm">
              {[
                ['Recovered', '#0d9488'],
                ['Outstanding', '#5086e5'],
              ].map(([name, color]) => (
                <span key={name} className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: color }} />
                  {name}
                </span>
              ))}
            </div>
            <div className="mt-2 h-[205px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={series} margin={{ top: 10, right: 8, left: 6, bottom: 0 }}>
                  <defs>
                    <linearGradient id="recovered" x1="0" x2="0" y1="0" y2="1">
                      <stop offset="0%" stopColor="#0d9488" stopOpacity=".19" />
                      <stop offset="100%" stopColor="#0d9488" stopOpacity=".02" />
                    </linearGradient>
                    <linearGradient id="outstanding" x1="0" x2="0" y1="0" y2="1">
                      <stop offset="0%" stopColor="#5086e5" stopOpacity=".14" />
                      <stop offset="100%" stopColor="#5086e5" stopOpacity=".02" />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="#e5ebf2" strokeDasharray="4 4" />
                  <XAxis
                    dataKey="date"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 12, fill: '#546277' }}
                    minTickGap={24}
                    tickMargin={9}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    width={64}
                    tickFormatter={(v) => formatCompactINR(Number(v))}
                    tick={{ fontSize: 12, fill: '#546277' }}
                  />
                  <Tooltip
                    formatter={(v, key) => [
                      formatCompactINR(Number(v)),
                      key === 'recovered' ? 'Recovered' : 'Outstanding',
                    ]}
                  />
                  <Area
                    type="monotone"
                    dataKey="outstanding"
                    stroke="#5086e5"
                    strokeWidth={2.5}
                    fill="url(#outstanding)"
                    isAnimationActive={false}
                  />
                  <Area
                    type="monotone"
                    dataKey="recovered"
                    stroke="#0d9488"
                    strokeWidth={2.5}
                    fill="url(#recovered)"
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </>
        )}
      </section>
    )
  }

  const days = Number(range.split(' ')[1])
  const data = performanceAmounts[0].map((outstanding, i) => ({
    date: relative(-Math.round(((9 - i) * (days - 1)) / 9)),
    outstanding: +(outstanding * (days === 7 ? 0.92 : days === 90 ? 1.12 : 1)).toFixed(2),
    recovered: +(performanceAmounts[1][i] * (days === 7 ? 0.8 : days === 90 ? 1.2 : 1)).toFixed(2),
  }))

  return (
    <section className={`${panel} min-w-0 p-5`}>
      <Heading title="Recovery Performance" description="Recovered vs. outstanding balance">
        <RangeSelect value={range} onChange={setRange} />
      </Heading>
      <div className="mt-4 flex flex-wrap gap-4 text-sm">
        {[
          ['Recovered', '#0d9488'],
          ['Outstanding', '#5086e5'],
        ].map(([name, color]) => (
          <span key={name} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: color }} />
            {name}
          </span>
        ))}
      </div>
      <div className="mt-2 h-[205px]">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 10, right: 8, left: 6, bottom: 0 }}>
            <defs>
              <linearGradient id="recovered" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="#0d9488" stopOpacity=".19" />
                <stop offset="100%" stopColor="#0d9488" stopOpacity=".02" />
              </linearGradient>
              <linearGradient id="outstanding" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="#5086e5" stopOpacity=".14" />
                <stop offset="100%" stopColor="#5086e5" stopOpacity=".02" />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="#e5ebf2" strokeDasharray="4 4" />
            <XAxis
              dataKey="date"
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 12, fill: '#546277' }}
              minTickGap={24}
              tickMargin={9}
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              width={53}
              domain={[0, 3]}
              ticks={[0, 0.75, 1.5, 2.25, 3]}
              tickFormatter={(v) => `₹${v}Cr`}
              tick={{ fontSize: 12, fill: '#546277' }}
            />
            <Tooltip
              formatter={(v, key) => [`₹${v} Cr`, key === 'recovered' ? 'Recovered' : 'Outstanding']}
            />
            <Area
              type="monotone"
              dataKey="outstanding"
              stroke="#5086e5"
              strokeWidth={2.5}
              fill="url(#outstanding)"
              isAnimationActive={false}
            />
            <Area
              type="monotone"
              dataKey="recovered"
              stroke="#0d9488"
              strokeWidth={2.5}
              fill="url(#recovered)"
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </section>
  )
}
