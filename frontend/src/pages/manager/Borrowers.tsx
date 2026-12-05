import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
} from 'lucide-react'
import { BorrowerFormModal } from '@/components/borrowers/BorrowerFormModal'
import { Badge } from '@/components/common/Badge'
import { Heading } from '@/components/common/Heading'
import { useRecoveryDemo } from '@/hooks/useRecoveryDemo'
import { api } from '@/services/api'
import type { BorrowerLanguage, BorrowerRecord, BorrowerStatus } from '@/types/api'
import { initials, money } from '@/utils/format'
import { button, field, muted, panel, primary } from '@/utils/styles'

const STATUS_OPTIONS: BorrowerStatus[] = ['active', 'resolved', 'disputed', 'inactive']
const LANGUAGE_OPTIONS: BorrowerLanguage[] = [
  'Hindi',
  'English',
  'Marathi',
  'Gujarati',
  'Tamil',
  'Telugu',
  'Kannada',
  'Bengali',
]

function maskPhonePreview(phone: string): string {
  const clean = phone.trim()
  if (clean.length <= 4) return '****'
  return `${'*'.repeat(Math.max(4, clean.length - 4))}${clean.slice(-4)}`
}

function maskEmailPreview(email: string | null): string | null {
  if (!email || !email.includes('@')) return null
  const [local, domain] = email.split('@')
  return `${local.slice(0, 2)}***@${domain}`
}

function statusTone(status: BorrowerStatus): number {
  if (status === 'resolved') return 0
  if (status === 'disputed') return 3
  if (status === 'inactive') return 2
  return 1
}

function priorityTone(priority: string | null): number {
  if (priority === 'critical' || priority === 'high') return 3
  if (priority === 'medium') return 2
  return 0
}

export function Borrowers() {
  const navigate = useNavigate()
  const { setNotice } = useRecoveryDemo()

  const [borrowers, setBorrowers] = useState<BorrowerRecord[]>([])
  const [page, setPage] = useState(1)
  const [limit] = useState(5)
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)

  const [searchInput, setSearchInput] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [languageFilter, setLanguageFilter] = useState('')
  const [showFilters, setShowFilters] = useState(false)

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [modalState, setModalState] = useState<{ open: boolean; borrower?: BorrowerRecord | null }>({
    open: false,
  })

  const reqIdRef = useRef(0)

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim())
      setPage(1)
    }, 250)
    return () => clearTimeout(timer)
  }, [searchInput])

  const loadBorrowers = useCallback(async () => {
    const reqId = ++reqIdRef.current
    setLoading(true)
    setError(null)
    try {
      const res = await api.borrowers.list({
        page,
        limit,
        search: debouncedSearch || undefined,
        status: statusFilter || undefined,
        language: languageFilter || undefined,
      })
      if (reqId !== reqIdRef.current) return
      setBorrowers(res.data || [])
      setTotal(res.pagination?.total ?? res.data?.length ?? 0)
      setTotalPages(res.pagination?.totalPages ?? 1)
    } catch (err) {
      if (reqId !== reqIdRef.current) return
      setBorrowers([])
      setError(err instanceof Error ? err.message : 'Failed to load borrowers')
    } finally {
      if (reqId === reqIdRef.current) setLoading(false)
    }
  }, [debouncedSearch, languageFilter, limit, page, statusFilter])

  useEffect(() => {
    void loadBorrowers()
    return () => {
      reqIdRef.current += 1
    }
  }, [loadBorrowers])

  const handleSaved = (saved: BorrowerRecord, mode: 'create' | 'edit') => {
    setModalState({ open: false })
    setNotice(
      mode === 'create'
        ? `Borrower ${saved.full_name} (${saved.external_borrower_ref}) created.`
        : `Borrower ${saved.full_name} updated.`,
    )
    if (mode === 'create' && page !== 1) {
      setPage(1)
    } else {
      void loadBorrowers()
    }
  }

  const startIndex = total === 0 ? 0 : (page - 1) * limit + 1
  const endIndex = Math.min(page * limit, total)

  return (
    <>
      <section className={`${panel} min-w-0 overflow-hidden`}>
        <div className="p-5">
          <Heading
            title="Borrower Directory"
            description="Manage organization borrowers, contact details, and linked recovery accounts."
          >
            <button
              className={primary}
              onClick={() => setModalState({ open: true, borrower: null })}
            >
              <Plus size={16} /> Add Borrower
            </button>
          </Heading>

          <div className="mt-4 flex flex-wrap gap-2">
            <label className={`${field} flex min-w-[240px] flex-1 items-center gap-2 sm:flex-initial`}>
              <Search size={16} className={muted} />
              <input
                aria-label="Search borrowers"
                className="min-w-0 flex-1 bg-transparent"
                placeholder="Search name, ref ID, city, phone..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
              />
            </label>

            <button
              className={button}
              aria-expanded={showFilters}
              onClick={() => setShowFilters((v) => !v)}
            >
              <SlidersHorizontal size={16} /> Filters
              {(statusFilter || languageFilter) && ' · Active'}
            </button>

            {showFilters && (
              <>
                <select
                  aria-label="Borrower status"
                  className={field}
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value)
                    setPage(1)
                  }}
                >
                  <option value="">All statuses</option>
                  {STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      {st.charAt(0).toUpperCase() + st.slice(1)}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Preferred language"
                  className={field}
                  value={languageFilter}
                  onChange={(e) => {
                    setLanguageFilter(e.target.value)
                    setPage(1)
                  }}
                >
                  <option value="">All languages</option>
                  {LANGUAGE_OPTIONS.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>
        </div>

        {loading ? (
          <div className="space-y-3 border-t border-[#e3e8ef] p-5" aria-label="Loading borrowers">
            {Array.from({ length: 4 }, (_, i) => (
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
              <button className={button} onClick={() => void loadBorrowers()}>
                <RefreshCw size={15} /> Retry
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto" tabIndex={0} aria-label="Borrowers directory table">
              <table className="w-full whitespace-nowrap text-left">
                <thead className="border-y border-[#e3e8ef] bg-[#f8fafc] text-[#546277]">
                  <tr>
                    {[
                      'Borrower',
                      'Ref ID',
                      'Location & Language',
                      'Cases & Risk',
                      'Active Outstanding',
                      'Status',
                      'Actions',
                    ].map((h) => (
                      <th className="px-3 py-3 font-semibold first:pl-5" key={h}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {borrowers.map((b) => {
                    const summary = b.caseSummary
                    const maskedEmail = maskEmailPreview(b.email)
                    return (
                      <tr
                        key={b.id}
                        onClick={() => navigate(`/manager/borrowers/${b.id}`)}
                        className="cursor-pointer border-b border-[#edf0f4] hover:bg-[#f8fbfd]"
                      >
                        <td className="px-3 py-2 pl-5">
                          <div className="flex min-h-11 items-center gap-2.5">
                            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[#eaf0fb] text-xs font-semibold text-[#36568d]">
                              {initials(b.full_name)}
                            </span>
                            <div>
                              <span className="block font-semibold text-[#172033]">
                                {b.full_name}
                              </span>
                              <span className={`block text-xs ${muted}`}>
                                {maskPhonePreview(b.phone)}
                                {maskedEmail ? ` · ${maskedEmail}` : ''}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className={`px-3 font-medium ${muted}`}>{b.external_borrower_ref}</td>
                        <td className="px-3">
                          <span>
                            {b.city}, {b.state}
                          </span>
                          <span className={`block text-xs ${muted}`}>{b.preferred_language}</span>
                        </td>
                        <td className="px-3">
                          {summary && summary.totalCases > 0 ? (
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-medium">
                                {summary.activeCasesCount}/{summary.totalCases} active
                              </span>
                              {summary.highestPriority && (
                                <Badge tone={priorityTone(summary.highestPriority)}>
                                  {summary.highestPriority}
                                  {summary.maxRiskScore !== null ? ` · ${summary.maxRiskScore}` : ''}
                                </Badge>
                              )}
                            </div>
                          ) : (
                            <span className={muted}>No linked cases</span>
                          )}
                        </td>
                        <td className="px-3 font-semibold">
                          {summary ? money(summary.totalOutstanding) : '₹0'}
                        </td>
                        <td className="px-3">
                          <Badge tone={statusTone(b.borrower_status)}>
                            {b.borrower_status.charAt(0).toUpperCase() + b.borrower_status.slice(1)}
                          </Badge>
                        </td>
                        <td className="px-3" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center gap-3">
                            <button
                              className="min-h-11 font-semibold text-[#08776b] hover:underline"
                              onClick={() => navigate(`/manager/borrowers/${b.id}`)}
                            >
                              View Details
                            </button>
                            <button
                              className="inline-flex min-h-9 items-center gap-1 rounded-md border border-[#dce3eb] px-2.5 text-xs font-semibold text-[#344054] hover:bg-slate-50"
                              aria-label={`Edit ${b.full_name}`}
                              onClick={() => setModalState({ open: true, borrower: b })}
                            >
                              <Pencil size={13} /> Edit
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>

              {borrowers.length === 0 && (
                <p className={`p-6 ${muted}`}>
                  {debouncedSearch || statusFilter || languageFilter
                    ? 'No borrowers match your search or filter criteria.'
                    : 'No borrowers found in your organization yet.'}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
              <span className={muted}>
                {total > 0
                  ? `${startIndex}–${endIndex} of ${total} borrowers (Page ${page} of ${totalPages})`
                  : '0 borrowers'}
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

      {modalState.open && (
        <BorrowerFormModal
          borrower={modalState.borrower}
          onClose={() => setModalState({ open: false })}
          onSaved={handleSaved}
        />
      )}
    </>
  )
}
