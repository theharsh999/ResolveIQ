import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AlertCircle, CheckCircle2, Info, RefreshCw } from 'lucide-react'
import { Badge } from '@/components/common/Badge'
import { Heading } from '@/components/common/Heading'
import { api } from '@/services/api'
import type { BorrowerGrievanceItem, RecoveryCaseListItem } from '@/types/api'
import { formatCaseLabel, formatDateTime } from '@/utils/caseFormat'
import { button, field, muted, panel, primary } from '@/utils/styles'

const GRIEVANCE_CATEGORIES = [
  ['balance_dispute', 'Incorrect Outstanding Amount / Balance Dispute'],
  ['payment_not_reflected', 'Payment Made But Not Reflected'],
  ['incorrect_contact_timing', 'Inappropriate Contact Timing'],
  ['harassment_complaint', 'Communication / Conduct Complaint'],
  ['other', 'Other Loan or Repayment Issue'],
] as const

export function BorrowerGrievances() {
  const [searchParams] = useSearchParams()
  const preselectedCase = searchParams.get('caseId') || ''

  const [cases, setCases] = useState<RecoveryCaseListItem[]>([])
  const [grievances, setGrievances] = useState<BorrowerGrievanceItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [caseId, setCaseId] = useState('')
  const [category, setCategory] = useState('balance_dispute')
  const [description, setDescription] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null)

  const loadData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [casesRes, grievancesRes] = await Promise.all([
        api.cases.list({ limit: 50 }),
        api.grievances.list('?limit=50'),
      ])
      const ownedCases = casesRes.data || []
      setCases(ownedCases)
      setGrievances(grievancesRes.data || [])

      const initialId =
        (preselectedCase && ownedCases.some((c) => c.id === preselectedCase) ? preselectedCase : '') ||
        ownedCases[0]?.id ||
        ''
      setCaseId((curr) => curr || initialId)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load grievances')
    } finally {
      setLoading(false)
    }
  }, [preselectedCase])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (submitting || !caseId) return

    const trimmed = description.trim()
    if (trimmed.length < 10) {
      setFeedback({ ok: false, text: 'Please describe your concern in at least 10 characters.' })
      return
    }

    setSubmitting(true)
    setFeedback(null)
    try {
      const res = await api.grievances.create({
        case_id: caseId,
        category,
        description: trimmed,
      })
      setDescription('')
      setFeedback({
        ok: true,
        text: `Grievance submitted (ID: ${res.data.id.slice(0, 8).toUpperCase()}). Our compliance team has been notified.`,
      })
      await loadData()
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to submit grievance',
      })
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="grid gap-4 lg:grid-cols-2">
        <div className={`${panel} h-64 animate-pulse p-5`} />
        <div className={`${panel} h-64 animate-pulse p-5`} />
      </div>
    )
  }

  if (error) {
    return (
      <section className={`${panel} space-y-4 p-5`}>
        <div role="alert" className="flex items-center gap-2 text-[#a32840]">
          <AlertCircle size={18} />
          <span className="font-semibold">{error}</span>
        </div>
        <button className={button} onClick={() => void loadData()}>
          <RefreshCw size={15} /> Retry
        </button>
      </section>
    )
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className={`${panel} p-5`}>
        <Heading
          title="Raise a Grievance or Dispute"
          description="Submit an official concern linked directly to your loan record."
        />
        {cases.length === 0 ? (
          <p className={`mt-4 ${muted}`}>No loan accounts linked to submit a grievance against.</p>
        ) : (
          <form className="mt-4 space-y-3" onSubmit={handleSubmit}>
            {feedback && (
              <div
                role="alert"
                className={`flex items-start gap-2 rounded-lg border p-3 text-xs ${
                  feedback.ok
                    ? 'border-[#a8d8ca] bg-[#eaf6f3] text-[#08685e]'
                    : 'border-[#f3c2c9] bg-[#fce9ea] text-[#a32840]'
                }`}
              >
                {feedback.ok ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
                <span>{feedback.text}</span>
              </div>
            )}

            <label className="grid gap-1 font-semibold text-[#344054]">
              Loan Reference
              <select
                className={field}
                value={caseId}
                disabled={submitting}
                onChange={(e) => setCaseId(e.target.value)}
              >
                {cases.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.case_reference} ({c.loan_account_number})
                  </option>
                ))}
              </select>
            </label>

            <label className="grid gap-1 font-semibold text-[#344054]">
              Category
              <select
                className={field}
                value={category}
                disabled={submitting}
                onChange={(e) => setCategory(e.target.value)}
              >
                {GRIEVANCE_CATEGORIES.map(([val, label]) => (
                  <option key={val} value={val}>
                    {label}
                  </option>
                ))}
              </select>
            </label>

            <label className="grid gap-1 font-semibold text-[#344054]">
              Issue Description *
              <textarea
                rows={4}
                className={`${field} h-auto py-2`}
                value={description}
                disabled={submitting}
                placeholder="Explain the discrepancy, payment reference, or conduct concern..."
                onChange={(e) => setDescription(e.target.value)}
                required
              />
            </label>

            <p className={`flex items-start gap-1.5 text-xs ${muted}`}>
              <Info size={14} className="mt-0.5 shrink-0 text-[#08776b]" />
              <span>
                Note: File attachments for grievances are not enabled in the current database schema; include exact transaction references or dates in your description. Only reviewers can close or resolve grievances.
              </span>
            </p>

            <div className="flex justify-end">
              <button type="submit" className={primary} disabled={submitting}>
                {submitting ? 'Submitting...' : 'Submit Grievance'}
              </button>
            </div>
          </form>
        )}
      </section>

      <section className={`${panel} p-5`}>
        <Heading
          title={`My Submitted Grievances (${grievances.length})`}
          description="Track review status and official resolution notes."
        />
        {grievances.length === 0 ? (
          <p className={`mt-4 ${muted}`}>You have not submitted any grievances or disputes.</p>
        ) : (
          <div className="mt-4 space-y-3">
            {grievances.map((g) => (
              <div key={g.id} className="rounded-lg border border-[#edf0f4] p-3.5 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-bold text-[#172033]">{formatCaseLabel(g.category)}</span>
                    <span className={`ml-2 text-xs ${muted}`}>
                      ID: {g.id.slice(0, 8).toUpperCase()}
                    </span>
                  </div>
                  <Badge
                    tone={
                      g.status === 'resolved' ? 0 : g.status === 'rejected' ? 1 : 3
                    }
                  >
                    {formatCaseLabel(g.status)}
                  </Badge>
                </div>
                <p className="text-sm text-[#344054]">{g.description}</p>
                {g.resolution_notes && (
                  <p className="rounded bg-[#eaf6f3] px-2.5 py-1.5 text-xs font-medium text-[#08685e]">
                    Resolution Update: {g.resolution_notes}
                  </p>
                )}
                <p className={`text-xs ${muted}`}>Submitted {formatDateTime(g.created_at)}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

