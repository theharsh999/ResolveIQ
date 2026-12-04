import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { Heading } from '@/components/common/Heading'
import { riskColors, riskShares, risks } from '@/data/demo'
import { muted, panel } from '@/utils/styles'

export function RiskChart() {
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

