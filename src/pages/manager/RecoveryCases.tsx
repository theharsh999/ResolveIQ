import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Search,
  SlidersHorizontal,
} from 'lucide-react'
import { Badge } from '@/components/common/Badge'
import { Heading } from '@/components/common/Heading'
import { api } from '@/services/api'
import type { AgentSummaryRecord, RecoveryCaseListItem } from '@/types/api'
import {
  CASE_CHANNEL_OPTIONS,
  CASE_PRIORITY_OPTIONS,
  CASE_STATUS_OPTIONS,
  caseStatusTone,
  formatCaseLabel,
  formatDateTime,
  priorityTone,
} from '@/utils/caseFormat'
import { initials, money } from '@/utils/format'
import { button, field, muted, panel } from '@/utils/styles'

type SortOption =
  | 'created_at:desc'
  | 'outstanding_amount:desc'
  | 'overdue_days:desc'
  | 'risk_score:desc'
  | 'next_followup_at:asc'

type RiskFilter = '' | 'high_critical' | 'medium' | 'low'

function riskRangeParams(riskFilter: RiskFilter): { minRiskScore?: number; maxRiskScore?: number } {
  if (riskFilter === 'high_critical') return { minRiskScore: 70, maxRiskScore: 100 }
  if (riskFilter === 'medium') return { minRiskScore: 40, maxRiskScore: 69 }
  if (riskFilter === 'low') return { minRiskScore: 0, maxRiskScore: 39 }
  return {}
}

export function RecoveryCases() {
  const navigate = useNavigate()

  const [cases, setCases] = useState<RecoveryCaseListItem[]>([])
  const [agents, setAgents] = useState<AgentSummaryRecord[]>([])
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [page, setPage] = useState(1)
  const limit = 10

  const [searchInput, setSearchInput] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [priorityFilter, setPriorityFilter] = useState('')
  const [riskFilter, setRiskFilter] = useState<RiskFilter>('')
  const [channelFilter, setChannelFilter] = useState('')
  const [agentFilter, setAgentFilter] = useState('')
  const [sortOption, setSortOption] = useState<SortOption>('created_at:desc')
  const [showFilters, setShowFilters] = useState(false)

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const reqIdRef = useRef(0)

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim())
      setPage(1)
    }, 250)
    return () => clearTimeout(timer)
  }, [searchInput])

  useEffect(() => {
    let active = true
    api.agents
      .list()
      .then((res) => {
        if (active) setAgents(res.data || [])
      })
      .catch(() => {
        if (active) setAgents([])
      })
    return () => {
      active = false
    }
  }, [])

  const loadCases = useCallback(async () => {
    const reqId = ++reqIdRef.current
    setLoading(true)
    setError(null)
    const [sortBy, sortOrder] = sortOption.split(':') as [
      'created_at' | 'outstanding_amount' | 'overdue_days' | 'risk_score' | 'next_followup_at',
      'asc' | 'desc',
    ]
    const riskBounds = riskRangeParams(riskFilter)

    try {
      const res = await api.cases.list({
        page,
        limit,
        search: debouncedSearch || undefined,
        status: statusFilter || undefined,
        priority: priorityFilter || undefined,
        channel: channelFilter || undefined,
        assignedAgentId: agentFilter || undefined,
        ...riskBounds,
        sortBy,
        sortOrder,
      })
      if (reqId !== reqIdRef.current) return
      setCases(res.data || [])
      setTotal(res.pagination?.total ?? res.data?.length ?? 0)
      setTotalPages(res.pagination?.totalPages ?? 1)
    } catch (err) {
      if (reqId !== reqIdRef.current) return
      setCases([])
      setError(err instanceof Error ? err.message : 'Failed to load recovery cases')
    } finally {
      if (reqId === reqIdRef.current) setLoading(false)
    }
  }, [
    agentFilter,
    channelFilter,
    debouncedSearch,
    limit,
    page,
    priorityFilter,
    riskFilter,
    sortOption,
    statusFilter,
  ])

  useEffect(() => {
    void loadCases()
    return () => {
      reqIdRef.current += 1
    }
  }, [loadCases])

  const hasActiveFilters = Boolean(
    statusFilter || priorityFilter || riskFilter || channelFilter || agentFilter,
  )

  const clearFilters = () => {
    setSearchInput('')
    setDebouncedSearch('')
    setStatusFilter('')
    setPriorityFilter('')
    setRiskFilter('')
    setChannelFilter('')
    setAgentFilter('')
    setSortOption('created_at:desc')
    setPage(1)
  }

  const startIndex = total === 0 ? 0 : (page - 1) * limit + 1
  const endIndex = Math.min(page * limit, total)

  return (
    <section className={`${panel} min-w-0 overflow-hidden`}>
      <div className="p-5">
        <Heading
          title="Recovery Cases"
          description="Monitor active recovery portfolios, follow-up schedules, risk scores, and agent ownership."
        >
          <select
            aria-label="Sort cases"
            className={field}
            value={sortOption}
            onChange={(e) => {
              setSortOption(e.target.value as SortOption)
              setPage(1)
            }}
          >
            <option value="created_at:desc">Sort: Newest First</option>
            <option value="outstanding_amount:desc">Sort: Highest Outstanding</option>
            <option value="overdue_days:desc">Sort: Most Overdue</option>
            <option value="risk_score:desc">Sort: Highest Risk Score</option>
            <option value="next_followup_at:asc">Sort: Earliest Follow-up</option>
          </select>
        </Heading>

        <div className="mt-4 flex flex-wrap gap-2">
          <label className={`${field} flex min-w-[240px] flex-1 items-center gap-2 sm:flex-initial`}>
            <Search size={16} className={muted} />
            <input
              aria-label="Search cases"
              className="min-w-0 flex-1 bg-transparent"
              placeholder="Search case ref, loan ID, or borrower..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </label>

          <button
            className={button}
            aria-expanded={showFilters}
            onClick={() => setShowFilters((v) => !v)}
          >
            <SlidersHorizontal size={16} /> Filters{hasActiveFilters && ' · Active'}
          </button>

          {(hasActiveFilters || searchInput) && (
            <button className={button} onClick={clearFilters}>
              Reset
            </button>
          )}
        </div>

        {showFilters && (
          <div className="mt-3 grid gap-2 border-t border-[#edf0f4] pt-3 sm:grid-cols-2 lg:grid-cols-5">
            <select
              aria-label="Case status filter"
              className={field}
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value)
                setPage(1)
              }}
            >
              <option value="">All statuses</option>
              {CASE_STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {formatCaseLabel(st)}
                </option>
              ))}
            </select>

            <select
              aria-label="Case priority filter"
              className={field}
              value={priorityFilter}
              onChange={(e) => {
                setPriorityFilter(e.target.value)
                setPage(1)
              }}
            >
              <option value="">All priorities</option>
              {CASE_PRIORITY_OPTIONS.map((p) => (
                <option key={p} value={p}>
                  {formatCaseLabel(p)}
                </option>
              ))}
            </select>

            <select
              aria-label="Risk score filter"
              className={field}
              value={riskFilter}
              onChange={(e) => {
                setRiskFilter(e.target.value as RiskFilter)
                setPage(1)
              }}
            >
              <option value="">All risk scores</option>
              <option value="high_critical">Score 70–100</option>
              <option value="medium">Score 40–69</option>
              <option value="low">Score 0–39</option>
            </select>

            <select
              aria-label="Recovery channel filter"
              className={field}
              value={channelFilter}
              onChange={(e) => {
                setChannelFilter(e.target.value)
                setPage(1)
              }}
            >
              <option value="">All channels</option>
              {CASE_CHANNEL_OPTIONS.map((ch) => (
                <option key={ch} value={ch}>
                  {formatCaseLabel(ch)}
                </option>
              ))}
            </select>

            <select
              aria-label="Assigned agent filter"
              className={field}
              value={agentFilter}
              onChange={(e) => {
                setAgentFilter(e.target.value)
                setPage(1)
              }}
            >
              <option value="">All agents</option>
              <option value="unassigned">Unassigned</option>
              {agents.map((ag) => (
                <option key={ag.id} value={ag.id}>
                  {ag.profiles?.full_name || ag.employee_code} ({ag.employee_code})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {loading ? (
        <div className="space-y-3 border-t border-[#e3e8ef] p-5" aria-label="Loading recovery cases">
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="h-12 animate-pulse rounded-lg bg-slate-100" />
          ))}
        </div>
      ) : error ? (
        <div className="border-t border-[#e3e8ef] p-5">
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#f3c2c9] bg-[#fce9ea] p-4 text-sm text-[#a32840]"
          >
            <div className="flex items-center gap-2">
              <AlertCircle size={18} className="shrink-0" />
              <span>{error}</span>
            </div>
            <button className={button} onClick={() => void loadCases()}>
              <RefreshCw size={15} /> Retry
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto" tabIndex={0} aria-label="Recovery cases directory table">
            <table className="w-full whitespace-nowrap text-left">
              <thead className="border-y border-[#e3e8ef] bg-[#f8fafc] text-[#546277]">
                <tr>
                  {[
                    'Borrower',
                    'Case / Loan Ref',
                    'Outstanding / Due',
                    'DPD',
                    'Priority & Risk',
                    'Assigned Agent',
                    'Channel & Follow-up',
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
                {cases.map((c) => {
                  const borrowerName = c.borrowers?.full_name || 'Unknown Borrower'
                  const agentName = c.agents?.profiles?.full_name
                  return (
                    <tr
                      key={c.id}
                      onClick={() => navigate(`/manager/cases/${c.id}`)}
                      className="cursor-pointer border-b border-[#edf0f4] hover:bg-[#f8fbfd]"
                    >
                      <td className="px-3 py-2.5 pl-5">
                        <button
                          className="flex min-h-11 items-center gap-2.5 text-left font-semibold hover:text-[#08776b]"
                          onClick={(e) => {
                            e.stopPropagation()
                            navigate(`/manager/borrowers/${c.borrower_id}`)
                          }}
                        >
                          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[#eaf0fb] text-xs font-bold text-[#36568d]">
                            {initials(borrowerName).slice(0, 2).toUpperCase()}
                          </span>
                          <span>
                            {borrowerName}
                            {c.borrowers && (
                              <span className={`block text-xs font-normal ${muted}`}>
                                {c.borrowers.city}, {c.borrowers.state}
                              </span>
                            )}
                          </span>
                        </button>
                      </td>
                      <td className="px-3">
                        <span className="font-semibold text-[#172033]">{c.case_reference}</span>
                        <span className={`block text-xs ${muted}`}>{c.loan_account_number}</span>
                      </td>
                      <td className="px-3">
                        <span className="font-semibold">{money(Number(c.outstanding_amount || 0))}</span>
                        <span className={`block text-xs ${muted}`}>
                          Due: {money(Number(c.due_amount || 0))}
                        </span>
                      </td>
                      <td className="px-3">{c.overdue_days}d</td>
                      <td className="px-3">
                        <div className="flex items-center gap-2">
                          <Badge tone={priorityTone(c.priority)}>{formatCaseLabel(c.priority)}</Badge>
                          <span className={`text-xs font-medium ${muted}`}>{c.risk_score}/100</span>
                        </div>
                      </td>
                      <td className="px-3">
                        {agentName ? (
                          <span>
                            {agentName}
                            <span className={`block text-xs ${muted}`}>{c.agents?.employee_code}</span>
                          </span>
                        ) : (
                          <span className={muted}>Unassigned</span>
                        )}
                      </td>
                      <td className="px-3">
                        <span>{formatCaseLabel(c.recovery_channel)}</span>
                        <span className={`block text-xs ${muted}`}>{formatDateTime(c.next_followup_at)}</span>
                      </td>
                      <td className="px-3">
                        <Badge tone={caseStatusTone(c.case_status)}>
                          {formatCaseLabel(c.case_status)}
                        </Badge>
                      </td>
                      <td className="px-3" onClick={(e) => e.stopPropagation()}>
                        <button
                          className="min-h-11 font-semibold text-[#08776b] hover:underline"
                          onClick={() => navigate(`/manager/cases/${c.id}`)}
                        >
                          View Case
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>

            {cases.length === 0 && (
              <p className={`p-6 ${muted}`}>
                {debouncedSearch || hasActiveFilters
                  ? 'No recovery cases match your search or filter criteria.'
                  : 'No recovery cases found in your organization yet.'}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
            <span className={muted}>
              {total > 0
                ? `${startIndex}–${endIndex} of ${total} cases (Page ${page} of ${totalPages})`
                : '0 cases'}
            </span>
            <div className="flex gap-2">
              <button
                className={`${button} disabled:opacity-50`}
                disabled={page <= 1}
                aria-label="Previous page"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft size={16} />
              </button>
              <button
                className={`${button} disabled:opacity-50`}
                disabled={page >= totalPages}
                aria-label="Next page"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  )
}
