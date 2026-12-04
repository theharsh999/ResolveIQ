import { Activity } from 'lucide-react'
import { Heading } from '@/components/common/Heading'
import { pipelineStages } from '@/data/demo'
import { relative } from '@/utils/format'
import { muted, panel } from '@/utils/styles'

const stageColors = ['#5487de', '#4d9fcd', '#36a9ae', '#25a691', '#0d9488']

export function RecoveryPipeline() {
  return (
    <section className={`${panel} p-5`}>
      <Heading title="Recovery Pipeline" description="Progress from case assignment to resolution.">
        <span className={`flex items-center gap-1.5 ${muted}`}>
          <Activity size={15} /> Demo snapshot · {relative(0)}
        </span>
      </Heading>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {pipelineStages.map(([name, value], i) => (
          <div key={name} className="relative rounded-lg border border-[#e5ebf2] bg-[#f8fafc] p-3">
            <p className={`font-medium ${muted}`}>{name}</p>
            <div className="mt-1 flex items-center justify-between">
              <strong className="text-xl tracking-tight">{value.toLocaleString('en-IN')}</strong>
              <span className="font-semibold text-[#08776b]">
                {Math.round((value / 1284) * 100)}%
              </span>
            </div>
            <div className="mt-2 h-1.5 rounded-full bg-[#e4ebf1]">
              <div
                className="h-full rounded-full"
                style={{ width: `${(value / 1284) * 100}%`, background: stageColors[i] }}
              />
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

