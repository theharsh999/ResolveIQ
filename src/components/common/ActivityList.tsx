import { Bell, CreditCard, ShieldAlert, ShieldCheck, Sparkles } from 'lucide-react'
import { Heading } from '@/components/common/Heading'
import { activity } from '@/data/demo'
import { muted, panel, tones } from '@/utils/styles'

export function ActivityList({
  title = 'Recent Activity',
  events = activity,
}: {
  title?: string
  events?: string[][]
}) {
  const icons = [CreditCard, ShieldAlert, Bell, Sparkles, ShieldCheck]
  return (
    <section className={`${panel} p-5`}>
      <Heading title={title} />
      <div className="mt-2 divide-y divide-[#edf0f4]">
        {events.map(([name, time], i) => {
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
    </section>
  )
}

