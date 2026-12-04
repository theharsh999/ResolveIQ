import { ArrowDownLeft, ArrowUpRight, ClipboardList, Gauge, ShieldAlert, Wallet } from 'lucide-react'
import { Badge } from '@/components/common/Badge'
import { muted, panel, tones } from '@/utils/styles'

const metrics = [
  ['Total Outstanding', '₹2.48 Cr', '+8.2%', 'vs. last month', Wallet, 1],
  ['Amount Recovered', '₹1.72 Cr', '+12.4%', 'vs. last month', ArrowDownLeft, 0],
  ['Active Recovery Cases', '1,284', '86 new', 'this month', ClipboardList, 1],
  ['High-Risk Borrowers', '186', '14 urgent', 'need attention', ShieldAlert, 3],
  ['Recovery Rate', '69.4%', '+5.6%', 'vs. last month', Gauge, 0],
] as const

export function KpiCards() {
  return (
    <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
      {metrics.map(([name, value, change, description, Icon, tone]) => (
        <section className={`${panel} p-4`} key={name}>
          <div className={`mb-3 grid size-9 place-items-center rounded-lg ${tones[tone]}`}>
            <Icon size={18} />
          </div>
          <p className={`font-medium ${muted}`}>{name}</p>
          <p className="mt-1 text-[26px] font-bold tracking-[-.04em]">{value}</p>
          <div className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-1">
            <Badge tone={tone === 3 ? 3 : name === 'Active Recovery Cases' ? 1 : 0}>
              {change.startsWith('+') && <ArrowUpRight size={13} className="mr-0.5" />}
              {change}
            </Badge>
            <span className={muted}>{description}</span>
          </div>
        </section>
      ))}
    </div>
  )
}

