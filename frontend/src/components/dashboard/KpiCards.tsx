import {
  AlertCircle,
  ArrowDownLeft,
  ClipboardList,
  Gauge,
  RefreshCw,
  ShieldAlert,
  Wallet,
} from 'lucide-react'
import { Badge } from '@/components/common/Badge'
import type { DashboardOverviewData } from '@/types/api'
import { formatCompactINR } from '@/utils/format'
import { button, muted, panel, tones } from '@/utils/styles'

const demoMetrics = [
  ['Total Outstanding', '₹2.48 Cr', '+8.2%', 'vs. last month', Wallet, 1],
  ['Amount Recovered', '₹1.72 Cr', '+12.4%', 'vs. last month', ArrowDownLeft, 0],
  ['Active Recovery Cases', '1,284', '86 new', 'this month', ClipboardList, 1],
  ['High-Risk Borrowers', '186', '14 urgent', 'need attention', ShieldAlert, 3],
  ['Recovery Rate', '69.4%', '+5.6%', 'vs. last month', Gauge, 0],
] as const

export function KpiCards({
  data,
  rangeLabel = 'Last 30 Days',
  loading = false,
  error = null,
  onRetry,
  live = false,
}: {
  data?: DashboardOverviewData | null
  rangeLabel?: string
  loading?: boolean
  error?: string | null
  onRetry?: () => void
  live?: boolean
}) {
  if (live && loading) {
    return (
      <div
        className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-5"
        aria-label="Loading KPI metrics"
      >
        {Array.from({ length: 5 }, (_, i) => (
          <section className={`${panel} animate-pulse p-4`} key={i}>
            <div className="mb-3 size-9 rounded-lg bg-slate-200" />
            <div className="h-4 w-28 rounded bg-slate-200" />
            <div className="mt-2 h-7 w-24 rounded bg-slate-200" />
            <div className="mt-3 h-5 w-32 rounded bg-slate-100" />
          </section>
        ))}
      </div>
    )
  }

  if (live && error) {
    return (
      <section role="alert" className={`${panel} flex flex-wrap items-center justify-between gap-3 p-4`}>
        <div className="flex items-center gap-3 text-[#a32840]">
          <AlertCircle size={18} />
          <div>
            <p className="font-semibold">Unable to load dashboard KPIs</p>
            <p className="text-xs text-[#546277]">{error}</p>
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

  if (live && data) {
    const k = data.kpis
    const liveMetrics = [
      [
        'Current Outstanding',
        formatCompactINR(k.currentOutstanding),
        `${k.overdueCasesCount} overdue`,
        'active portfolio',
        Wallet,
        1,
      ],
      [
        'Payments Collected',
        formatCompactINR(k.paymentsCollectedInPeriod),
        rangeLabel,
        'verified gateway inflows',
        ArrowDownLeft,
        0,
      ],
      [
        'Active Recovery Cases',
        k.activeCasesCount.toLocaleString('en-IN'),
        `${k.casesOpenedInPeriod} opened`,
        `${k.casesResolvedInPeriod} resolved in period`,
        ClipboardList,
        1,
      ],
      [
        'High-Risk Borrowers',
        k.highRiskBorrowersCount.toLocaleString('en-IN'),
        k.highRiskBorrowersCount > 0 ? 'High / Critical' : 'None flagged',
        'active priority cases',
        ShieldAlert,
        3,
      ],
      [
        'Period Collection Rate',
        `${k.periodCollectionRate}%`,
        `${k.promiseFulfilmentRate}% PTP`,
        'promise fulfilment',
        Gauge,
        0,
      ],
    ] as const

    return (
      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
        {liveMetrics.map(([name, value, badgeText, description, Icon, tone]) => (
          <section className={`${panel} p-4`} key={name}>
            <div className={`mb-3 grid size-9 place-items-center rounded-lg ${tones[tone]}`}>
              <Icon size={18} />
            </div>
            <p className={`font-medium ${muted}`}>{name}</p>
            <p className="mt-1 text-[26px] font-bold tracking-[-.04em]">{value}</p>
            <div className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-1">
              <Badge tone={tone === 3 ? 3 : name === 'Active Recovery Cases' ? 1 : 0}>
                {badgeText}
              </Badge>
              <span className={muted}>{description}</span>
            </div>
          </section>
        ))}
      </div>
    )
  }

  if (live) {
    return (
      <section className={`${panel} p-4`}>
        <p className={muted}>No dashboard KPI data available.</p>
      </section>
    )
  }

  return (
    <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
      {demoMetrics.map(([name, value, change, description, Icon, tone]) => (
        <section className={`${panel} p-4`} key={name}>
          <div className={`mb-3 grid size-9 place-items-center rounded-lg ${tones[tone]}`}>
            <Icon size={18} />
          </div>
          <p className={`font-medium ${muted}`}>{name}</p>
          <p className="mt-1 text-[26px] font-bold tracking-[-.04em]">{value}</p>
          <div className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-1">
            <Badge tone={tone === 3 ? 3 : name === 'Active Recovery Cases' ? 1 : 0}>
              {change}
            </Badge>
            <span className={muted}>{description}</span>
          </div>
        </section>
      ))}
    </div>
  )
}
