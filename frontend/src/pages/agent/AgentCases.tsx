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
import type { RecoveryCaseListItem } from '@/types/api'
import {
  CASE_PRIORITY_OPTIONS,
  CASE_STATUS_OPTIONS,
  caseStatusTone,
  formatCaseLabel,
  formatDateTime,
  priorityTone,
} from '@/utils/caseFormat'
import { money } from '@/utils/format'
import { button, field, muted, panel } from '@/utils/styles'

type SortOption =
  | 'next_followup_at:asc'
  | 'overdue_days:desc'
  | 'outstanding_amount:desc'
  | 'risk_score:desc'
  | 'created_at:desc'

type FollowupFilter = '' | 'overdue' | 'today' | 'upcoming' | 'unscheduled'
type RiskFilter = '' | 'high_critical' | 'medium' | 'low'

function followupStatusIndicator(iso: string | null | undefined, caseStatus: string): {
  label: string
  tone: number
} {
  if (['resolved', 'closed'].includes(caseStatus)) return { label: 'Closed', tone: 0 }
  if (!iso) return { label: 'Unscheduled', tone: 1 }
  const ms = new Date(iso).getTime()
  if (!Number.isFinite(ms)) return { label: 'Unscheduled', tone: 1 }
  const now = new Date()
  if (ms < now.getTime()) return { label: 'Overdue Follow-up', tone: 3 }
  const endToday = new Date(now)
  endToday.setHours(23, 59, 59, 999)
  if (ms <= endToday.getTime()) return { label: 'Due Today', tone: 2 }
  return { label: 'Upcoming', tone: 0 }
}

export function AgentCases() {
  const navigate = useNavigate()
  const [cases, setCases] = useState<RecoveryCaseListItem[]>([])
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [page, setPage] = useState(1)
  const limit = 10

  const [searchInput, setSearchInput] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [priorityFilter, setPriorityFilter] = useState('')
  const [riskFilter, setRiskFilter] = useState<RiskFilter>('')
  const [followupFilter, setFollowupFilter] = useState<FollowupFilter>('')
  const [sortOption, setSortOption] = useState<SortOption>('next_followup_at:asc')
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

  const loadCases = useCallback(async () => {
    const reqId = ++reqIdRef.current
    setLoading(true)
    setError(null)
    const [sortBy, sortOrder] = sortOption.split(':') as [
      'next_followup_at' | 'overdue_days' | 'outstanding_amount' | 'risk_score' | 'created_at',
      'asc' | 'desc',
    ]

    const riskBounds =
      riskFilter === 'high_critical'
        ? { minRiskScore: 70, maxRiskScore: 100 }
        : riskFilter === 'medium'
          ? { minRiskScore: 40, maxRiskScore: 69 }
          : riskFilter === 'low'
            ? { minRiskScore: 0, maxRiskScore: 39 }
            : {}

    try {
      const res = await api.cases.list({
        page,
        limit,
        search: debouncedSearch || undefined,
        status: statusFilter || undefined,
        priority: priorityFilter || undefined,
        followup: followupFilter || undefined,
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
      setError(err instanceof Error ? err.message : 'Failed to load assigned cases')
    } finally {
      if (reqId === reqIdRef.current) setLoading(false)
    }
  }, [debouncedSearch, followupFilter, limit, page, priorityFilter, riskFilter, sortOption, statusFilter])

  useEffect(() => {
    void loadCases()
    return () => {
      reqIdRef.current += 1
    }
  }, [loadCases])

  const hasFilters = Boolean(statusFilter || priorityFilter || riskFilter || followupFilter)

  const resetAll = () => {
    setSearchInput('')
    setDebouncedSearch('')
    setStatusFilter('')
    setPriorityFilter('')
    setRiskFilter('')
    setFollowupFilter('')
    setSortOption('next_followup_at:asc')
    setPage(1)
  }

  return (
    <section className={`${panel} min-w-0 overflow-hidden`}>
      <div className="p-4 sm:p-5">
        <Heading
          title="My Assigned Cases"
          description="Only cases assigned to you are returned by the server."
        >
          <select
            aria-label="Sort assigned cases"
            className={field}
            value={sortOption}
            onChange={(e) => {
              setSortOption(e.target.value as SortOption)
              setPage(1)
            }}
          >
            <option value="next_followup_at:asc">Sort: Earliest Follow-up</option>
            <option value="overdue_days:desc">Sort: Most Overdue</option>
            <option value="outstanding_amount:desc">Sort: Highest Outstanding</option>
            <option value="risk_score:desc">Sort: Highest Risk</option>
            <option value="created_at:desc">Sort: Newest</option>
          </select>
        </Heading>

        <div className="mt-4 flex flex-wrap gap-2">
          <label className={`${field} flex min-w-[220px] flex-1 items-center gap-2`}>
            <Search size={16} className={muted} />
            <input
              aria-label="Search assigned cases"
              className="min-w-0 flex-1 bg-transparent"
              placeholder="Search borrower name, case ref, loan ID..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </label>
          <button
            className={button}
            aria-expanded={showFilters}
            onClick={() => setShowFilters((v) => !v)}
          >
            <SlidersHorizontal size={16} /> Filters{hasFilters && ' · Active'}
          </button>
          {(hasFilters || searchInput) && (
            <button className={button} onClick={resetAll}>
              Reset
            </button>
          )}
        </div>

        {showFilters && (
          <div className="mt-3 grid gap-2 border-t border-[#edf0f4] pt-3 sm:grid-cols-2 lg:grid-cols-4">
            <select
              aria-label="Filter by status"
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
              aria-label="Filter by priority"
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
              aria-label="Filter by risk score"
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
              aria-label="Filter by follow-up window"
              className={field}
              value={followupFilter}
              onChange={(e) => {
                setFollowupFilter(e.target.value as FollowupFilter)
                setPage(1)
              }}
            >
              <option value="">All follow-up dates</option>
              <option value="overdue">Overdue Follow-ups</option>
              <option value="today">Due Today</option>
              <option value="upcoming">Upcoming Follow-ups</option>
              <option value="unscheduled">Unscheduled</option>
            </select>
          </div>
        )}
      </div>

      {loading ? (
        <div className="space-y-3 border-t border-[#e3e8ef] p-5" aria-label="Loading assigned cases">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="h-14 animate-pulse rounded-lg bg-slate-100" />
          ))}
        </div>
      ) : error ? (
        <div className="border-t border-[#e3e8ef] p-5">
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#f3c2c9] bg-[#fce9ea] p-4 text-sm text-[#a32840]"
          >
            <div className="flex items-center gap-2">
              <AlertCircle size={18} />
              <span>{error}</span>
            </div>
            <button className={button} onClick={() => void loadCases()}>
              <RefreshCw size={15} /> Retry
            </button>
          </div>
        </div>
      ) : cases.length === 0 ? (
        <div className="border-t border-[#e3e8ef] p-6">
          <p className={muted}>
            {debouncedSearch || hasFilters
              ? 'No assigned cases match your search or filters.'
              : 'You have no assigned cases in your queue right now.'}
          </p>
        </div>
      ) : (
        <>
          <div className="divide-y divide-[#edf0f4] border-t border-[#e3e8ef] md:hidden">
            {cases.map((c) => {
              const followup = followupStatusIndicator(c.next_followup_at, c.case_status)
              return (
                <button
                  key={c.id}
                  onClick={() => navigate(`/agent/cases/${c.id}`)}
                  className="block w-full space-y-2 p-4 text-left hover:bg-[#f8fbfd]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-[#172033]">{c.borrowers?.full_name || 'Borrower'}</p>
                      <p className={`text-xs ${muted}`}>
                        {c.case_reference} · {c.loan_account_number}
                      </p>
                    </div>
                    <Badge tone={caseStatusTone(c.case_status)}>{formatCaseLabel(c.case_status)}</Badge>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="font-semibold">
                      {money(Number(c.outstanding_amount || 0))} ({c.overdue_days}d DPD)
                    </span>
                    <Badge tone={followup.tone}>{followup.label}</Badge>
                  </div>
                </button>
              )
            })}
          </div>

          <div className="hidden overflow-x-auto md:block" tabIndex={0} aria-label="Assigned cases table">
            <table className="w-full whitespace-nowrap text-left">
              <thead className="border-y border-[#e3e8ef] bg-[#f8fafc] text-[#546277]">
                <tr>
                  {[
                    'Borrower',
                    'Case / Loan Ref',
                    'Outstanding / Due',
                    'DPD & Risk',
                    'Follow-up Status',
                    'Case Status',
                    'Action',
                  ].map((h) => (
                    <th key={h} className="px-3 py-3 font-semibold first:pl-5">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {cases.map((c) => {
                  const followup = followupStatusIndicator(c.next_followup_at, c.case_status)
                  return (
                    <tr
                      key={c.id}
                      onClick={() => navigate(`/agent/cases/${c.id}`)}
                      className="cursor-pointer border-b border-[#edf0f4] hover:bg-[#f8fbfd]"
                    >
                      <td className="px-3 py-3 pl-5">
                        <p className="font-semibold text-[#172033]">
                          {c.borrowers?.full_name || 'Borrower'}
                        </p>
                        {c.borrowers && (
                          <p className={`text-xs ${muted}`}>
                            {c.borrowers.city}, {c.borrowers.state} · {c.borrowers.preferred_language}
                          </p>
                        )}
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
                      <td className="px-3">
                        <div className="flex items-center gap-2">
                          <span>{c.overdue_days}d</span>
                          <Badge tone={priorityTone(c.priority)}>{formatCaseLabel(c.priority)}</Badge>
                          <span className={`text-xs ${muted}`}>{c.risk_score}/100</span>
                        </div>
                      </td>
                      <td className="px-3">
                        <Badge tone={followup.tone}>{followup.label}</Badge>
                        <span className={`mt-0.5 block text-xs ${muted}`}>
                          {formatDateTime(c.next_followup_at)}
                        </span>
                      </td>
                      <td className="px-3">
                        <Badge tone={caseStatusTone(c.case_status)}>
                          {formatCaseLabel(c.case_status)}
                        </Badge>
                      </td>
                      <td className="px-3" onClick={(e) => e.stopPropagation()}>
                        <button
                          className="min-h-11 font-semibold text-[#08776b] hover:underline"
                          onClick={() => navigate(`/agent/cases/${c.id}`)}
                        >
                          Open Workspace
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
            <span className={muted}>
              Showing {(page - 1) * limit + 1}–{Math.min(page * limit, total)} of {total} cases (Page{' '}
              {page} of {totalPages})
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

