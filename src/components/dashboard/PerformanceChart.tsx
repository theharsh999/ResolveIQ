import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Heading } from '@/components/common/Heading'
import { RangeSelect } from '@/components/common/RangeSelect'
import { performanceAmounts } from '@/data/demo'
import { relative } from '@/utils/format'
import { panel } from '@/utils/styles'

export function PerformanceChart({
  range,
  setRange,
}: {
  range: string
  setRange: (s: string) => void
}) {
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

