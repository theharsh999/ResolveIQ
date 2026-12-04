import { Activity, AlertCircle, RefreshCw } from 'lucide-react'
import { Heading } from '@/components/common/Heading'
import { pipelineStages } from '@/data/demo'
import type { RecoveryPipelineData } from '@/types/api'
import { relative } from '@/utils/format'
import { button, muted, panel } from '@/utils/styles'

const stageColors = ['#5487de', '#4d9fcd', '#36a9ae', '#25a691', '#0d9488']

export function RecoveryPipeline({
  data,
  loading = false,
  error = null,
  onRetry,
  live = false,
}: {
  data?: RecoveryPipelineData | null
  loading?: boolean
  error?: string | null
  onRetry?: () => void
  live?: boolean
}) {
  if (live && loading) {
    return (
      <section className={`${panel} animate-pulse p-5`}>
        <Heading title="Recovery Pipeline" description="Progress from case assignment to resolution." />
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="h-24 rounded-lg border border-[#e5ebf2] bg-[#f8fafc] p-3" />
          ))}
        </div>
      </section>
    )
  }

  if (live && error) {
    return (
      <section className={`${panel} flex flex-wrap items-center justify-between gap-3 p-5`}>
        <div className="flex items-center gap-2 text-[#a32840]">
          <AlertCircle size={18} />
          <div>
            <p className="font-semibold">Unable to load recovery pipeline</p>
            <p className={`text-xs ${muted}`}>{error}</p>
          </div>
        </div>
        {onRetry && (
          <button className={button} onClick={onRetry}>
            <RefreshCw size={15} /> Retry
          </button>
        )}
      </section>
    )
  }

  if (live) {
    const totalCases = data?.totalCases ?? 0
    const stages = data?.stages || []

    return (
      <section className={`${panel} p-5`}>
        <Heading title="Recovery Pipeline" description="Progress from case assignment to resolution.">
          <span className={`flex items-center gap-1.5 ${muted}`}>
            <Activity size={15} /> Live total · {totalCases.toLocaleString('en-IN')} cases
          </span>
        </Heading>
        {totalCases === 0 || stages.length === 0 ? (
          <p className={`mt-4 ${muted}`}>No recovery cases found in the pipeline yet.</p>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            {stages.map((item, i) => {
              const pct = totalCases > 0 ? Math.round((item.count / totalCases) * 100) : 0
              return (
                <div
                  key={item.stage}
                  className="relative rounded-lg border border-[#e5ebf2] bg-[#f8fafc] p-3"
                >
                  <p className={`font-medium ${muted}`}>{item.stage}</p>
                  <div className="mt-1 flex items-center justify-between">
                    <strong className="text-xl tracking-tight">
                      {item.count.toLocaleString('en-IN')}
                    </strong>
                    <span className="font-semibold text-[#08776b]">{pct}%</span>
                  </div>
                  <div className="mt-2 h-1.5 rounded-full bg-[#e4ebf1]">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.min(100, pct)}%`,
                        background: stageColors[i % stageColors.length],
                      }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>
    )
  }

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
