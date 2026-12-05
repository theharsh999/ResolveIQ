import { useState } from 'react'
import { ArrowRight, ChevronLeft, ChevronRight, Search, SlidersHorizontal } from 'lucide-react'
import { Badge } from '@/components/common/Badge'
import { Heading } from '@/components/common/Heading'
import { risks } from '@/data/demo'
import type { RecoveryCase } from '@/types/recovery'
import { initials, money, relative } from '@/utils/format'
import { button, field, muted, panel } from '@/utils/styles'

export function CaseTable({
  title,
  rows,
  open,
  mode,
  action,
  all,
}: {
  title: string
  rows: RecoveryCase[]
  open: (c: RecoveryCase) => void
  mode?: string
  action?: (c: RecoveryCase, type: string) => void
  all?: () => void
}) {
  const [query, setQuery] = useState('')
  const [risk, setRisk] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(0)
  const [filters, setFilters] = useState(false)

  const filtered = rows.filter(
    (c) =>
      `${c.name} ${c.id} ${c.agent} ${c.city} ${c.email}`
        .toLowerCase()
        .includes(query.toLowerCase()) &&
      (!risk || c.risk === risk) &&
      (!status || c.status === status),
  )

  const current = Math.min(page, Math.max(0, Math.ceil(filtered.length / 4) - 1))
  const borrower = mode === 'Borrowers'
  const agent = mode === 'Agent Allocation'

  return (
    <section className={`${panel} min-w-0 overflow-hidden`}>
      <div className="p-5">
        <Heading title={title} description="Review borrower cases and upcoming actions.">
          {all && (
            <button className={button} onClick={all}>
              View all cases <ArrowRight size={15} />
            </button>
          )}
        </Heading>
        <div className="mt-4 flex flex-wrap gap-2">
          <label className={`${field} flex items-center gap-2`}>
            <Search size={16} />
            <input
              aria-label="Search cases"
              className="min-w-0 bg-transparent"
              placeholder="Search cases..."
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setPage(0)
              }}
            />
          </label>
          <button
            className={button}
            aria-expanded={filters}
            onClick={() => setFilters(!filters)}
          >
            <SlidersHorizontal size={16} /> Filters{(risk || status) && ' · Active'}
          </button>
          {filters && (
            <>
              <select
                aria-label="Risk level"
                className={field}
                value={risk}
                onChange={(e) => {
                  setRisk(e.target.value)
                  setPage(0)
                }}
              >
                <option value="">All risk levels</option>
                {risks.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
              <select
                aria-label="Case status"
                className={field}
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value)
                  setPage(0)
                }}
              >
                <option value="">All statuses</option>
                {[...new Set(rows.map((c) => c.status))].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </>
          )}
        </div>
      </div>

      <div className="overflow-x-auto" tabIndex={0} aria-label="Recovery cases table">
        <table className="w-full whitespace-nowrap text-left">
          <thead className="border-y border-[#e3e8ef] bg-[#f8fafc] text-[#546277]">
            <tr>
              {[
                'Borrower',
                'Loan ID',
                'Outstanding',
                'DPD',
                'Risk Level',
                'Assigned Agent',
                borrower ? 'Due Date' : 'Next Follow-up',
                'Status',
                'Action',
              ].map((h) => (
                <th className="px-3 py-3 font-semibold first:pl-5" key={h}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.slice(current * 4, current * 4 + 4).map((c) => (
              <tr
                onClick={() => open(c)}
                className="cursor-pointer border-b border-[#edf0f4] hover:bg-[#f8fbfd]"
                key={c.id}
              >
                <td className="px-3 py-2 pl-5">
                  <button
                    className="flex min-h-11 items-center gap-2 text-left font-semibold"
                    onClick={(e) => {
                      e.stopPropagation()
                      open(c)
                    }}
                  >
                    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[#eaf0fb] text-xs text-[#36568d]">
                      {initials(c.name)}
                    </span>
                    <span>
                      {c.name}
                      {(borrower || agent) && (
                        <span className={`block font-normal ${muted}`}>
                          {borrower ? c.email : c.city}
                        </span>
                      )}
                    </span>
                  </button>
                </td>
                <td className={`px-3 ${muted}`}>{c.id}</td>
                <td className="px-3 font-semibold">{money(c.amount)}</td>
                <td className="px-3">{c.dpd}d</td>
                <td className="px-3">
                  <Badge tone={risks.indexOf(c.risk)}>
                    {c.risk}
                    {borrower && ` · ${c.score}`}
                  </Badge>
                </td>
                <td className="px-3">{c.agent}</td>
                <td className="px-3">{borrower ? relative(-c.dpd) : c.next}</td>
                <td className="px-3">
                  <Badge
                    tone={
                      c.status === 'Escalated' ? 3 : c.status === 'Promise to Pay' ? 0 : 1
                    }
                  >
                    {c.status}
                  </Badge>
                </td>
                <td className="px-3">
                  {agent && action ? (
                    <select
                      className={field}
                      aria-label={`Action for ${c.name}`}
                      value=""
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) =>
                        e.target.value === 'View Details' ? open(c) : action(c, e.target.value)
                      }
                    >
                      <option value="" disabled>
                        Choose action
                      </option>
                      {[
                        'View Details',
                        'Log Interaction',
                        'Schedule Callback',
                        'Record Payment Promise',
                        'Raise Dispute / Grievance',
                      ].map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  ) : (
                    <button
                      className="min-h-11 font-semibold text-[#08776b]"
                      onClick={(e) => {
                        e.stopPropagation()
                        open(c)
                      }}
                    >
                      View Case
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!filtered.length && <p className={`p-6 ${muted}`}>No cases match your filters.</p>}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
        <span className={muted}>
          {filtered.length
            ? `${current * 4 + 1}–${Math.min(current * 4 + 4, filtered.length)} of ${filtered.length} cases`
            : '0 cases'}
        </span>
        <div className="flex gap-2">
          <button
            className={`${button} disabled:opacity-50`}
            disabled={!current}
            aria-label="Previous page"
            onClick={() => setPage(current - 1)}
          >
            <ChevronLeft size={16} />
          </button>
          <button
            className={`${button} disabled:opacity-50`}
            disabled={(current + 1) * 4 >= filtered.length}
            aria-label="Next page"
            onClick={() => setPage(current + 1)}
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>
    </section>
  )
}

