import { AlertCircle, Bell, CreditCard, RefreshCw, ShieldAlert, ShieldCheck, Sparkles } from 'lucide-react'
import { Heading } from '@/components/common/Heading'
import { activity } from '@/data/demo'
import { button, muted, panel, tones } from '@/utils/styles'

export function ActivityList({
  title = 'Recent Activity',
  events,
  loading = false,
  error = null,
  emptyMessage = 'No recent activity recorded yet.',
  onRetry,
  live = false,
}: {
  title?: string
  events?: string[][]
  loading?: boolean
  error?: string | null
  emptyMessage?: string
  onRetry?: () => void
  live?: boolean
}) {
  const icons = [CreditCard, ShieldAlert, Bell, Sparkles, ShieldCheck]
  const resolvedEvents = live ? events || [] : events || activity

  return (
    <section className={`${panel} p-5`}>
      <Heading title={title}>
        {live && error && onRetry && (
          <button className={button} onClick={onRetry}>
            <RefreshCw size={15} /> Retry
          </button>
        )}
      </Heading>

      {live && loading ? (
        <div className="mt-3 space-y-3 animate-pulse">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="flex items-center gap-3 py-2">
              <div className="size-8 rounded-lg bg-slate-200" />
              <div className="flex-1 space-y-1.5">
                <div className="h-4 w-48 rounded bg-slate-200" />
                <div className="h-3 w-32 rounded bg-slate-100" />
              </div>
            </div>
          ))}
        </div>
      ) : live && error ? (
        <div
          role="alert"
          className="mt-3 flex items-center gap-2 rounded-lg bg-[#fce9ea] p-3 text-sm text-[#a32840]"
        >
          <AlertCircle size={17} className="shrink-0" />
          <span>{error}</span>
        </div>
      ) : resolvedEvents.length === 0 ? (
        <p className={`mt-3 ${muted}`}>{emptyMessage}</p>
      ) : (
        <div className="mt-2 divide-y divide-[#edf0f4]">
          {resolvedEvents.map(([name, time], i) => {
            const Icon = icons[i % icons.length]
            return (
              <div key={`${name}-${i}`} className="flex items-start gap-3 py-3">
                <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${tones[i % 4]}`}>
                  <Icon size={16} />
                </span>
                <div>
                  <p className="font-semibold">{name}</p>
                  <p className={`mt-1 ${muted}`}>{time}</p>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
