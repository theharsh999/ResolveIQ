import { ShieldCheck } from 'lucide-react'
import { ActivityList } from '@/components/common/ActivityList'
import { Badge } from '@/components/common/Badge'
import { Heading } from '@/components/common/Heading'
import { alertTypes, cases } from '@/data/demo'
import { useRecoveryDemo } from '@/hooks/useRecoveryDemo'
import { relative } from '@/utils/format'
import { button, muted, panel } from '@/utils/styles'

export function ComplianceCenter() {
  const { reviewed, openAlertReview } = useRecoveryDemo()

  const summaryCards = [
    ['Total alerts', 4],
    ['Resolved alerts', reviewed.length],
    ['Pending reviews', 4 - reviewed.length],
    ['Contact timing', 1],
    ['Excessive follow-ups', 1],
    ['Grievances', 1],
  ] as const

  const auditEvents = [
    ...reviewed.map((i) => [
      `Alert reviewed: ${alertTypes[i]}`,
      `Aarav Mehta · ${cases[i].id} · This session`,
    ]),
    ['Sample compliance check completed', `System · ${relative(0)}`],
    ['Case allocation recorded', 'Priya Shah · Demo record'],
  ]

  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {summaryCards.map(([label, count]) => (
          <section className={`${panel} p-4`} key={label}>
            <ShieldCheck className="mb-2 text-[#08776b]" size={19} />
            <p className={muted}>{label}</p>
            <p className="text-2xl font-bold">{count}</p>
          </section>
        ))}
      </div>

      <section className={`${panel} p-5`}>
        <Heading title="Compliance Alerts" />
        <div className="mt-3 overflow-x-auto" tabIndex={0} aria-label="Compliance alerts table">
          <table className="w-full whitespace-nowrap text-left">
            <thead className="bg-[#f8fafc]">
              <tr>
                {['Case ID', 'Agent', 'Alert type', 'Severity', 'Date', 'Status', 'Review'].map(
                  (h) => (
                    <th className="p-3" key={h}>
                      {h}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {alertTypes.map((x, i) => (
                <tr className="border-b border-[#e3e8ef]" key={x}>
                  <td className="p-3">{cases[i].id}</td>
                  <td className="p-3">{cases[i].agent}</td>
                  <td className="p-3">{x}</td>
                  <td className="p-3">
                    <Badge tone={i === 1 ? 3 : 2}>{i === 1 ? 'High' : 'Medium'}</Badge>
                  </td>
                  <td className="p-3">{relative(-i)}</td>
                  <td className="p-3">
                    {reviewed.includes(i) ? 'Resolved' : 'Pending review'}
                  </td>
                  <td className="p-3">
                    <button
                      className={button}
                      onClick={() => openAlertReview(i, cases[i])}
                    >
                      Review
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <ActivityList title="Audit Trail" events={auditEvents} />
    </>
  )
}

