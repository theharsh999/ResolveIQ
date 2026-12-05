import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { AlertCircle, ChevronLeft, Info, RefreshCw } from 'lucide-react'
import { Badge } from '@/components/common/Badge'
import { Heading } from '@/components/common/Heading'
import { api } from '@/services/api'
import type { CaseDetailsData } from '@/types/api'
import {
  caseStatusTone,
  formatCaseLabel,
  formatDateTime,
  formatShortDate,
} from '@/utils/caseFormat'
import { money } from '@/utils/format'
import { button, muted, panel, primary } from '@/utils/styles'

const STATUS_EXPLANATION: Record<string, string> = {
  new: 'Your loan account was recently logged for repayment follow-up.',
  assigned: 'A recovery specialist has been assigned to assist you with repayment options.',
  contacted: 'We have initiated contact regarding your repayment balance.',
  follow_up: 'Your account is scheduled for a follow-up check-in.',
  promise_to_pay: 'An active repayment commitment is recorded on your account.',
  escalated: 'Your account is under senior review or active dispute verification.',
  disputed: 'A formal balance or account dispute is currently open on this loan.',
  resolved: 'Your loan recovery case has been resolved.',
  closed: 'This recovery case is closed.',
}

export function BorrowerLoanDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [details, setDetails] = useState<CaseDetailsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadLoan = useCallback(async () => {
    if (!id) return
    setLoading(true)
    setError(null)
    try {
      const res = await api.cases.getDetails(id)
      setDetails(res.data)
    } catch (err) {
      setDetails(null)
      setError(err instanceof Error ? err.message : 'Unable to load loan details')
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    void loadLoan()
  }, [loadLoan])

  if (loading) {
    return <div className={`${panel} h-64 animate-pulse p-5`} />
  }

  if (error || !details) {
    return (
      <section className={`${panel} space-y-4 p-5`}>
        <div role="alert" className="flex items-center gap-2 text-[#a32840]">
          <AlertCircle size={18} />
          <span className="font-semibold">{error || 'Loan record not found'}</span>
        </div>
        <div className="flex gap-2">
          <button className={button} onClick={() => void loadLoan()}>
            <RefreshCw size={15} /> Retry
          </button>
          <button className={button} onClick={() => navigate('/borrower/loans')}>
            <ChevronLeft size={15} /> Back to My Loans
          </button>
        </div>
      </section>
    )
  }

  const { caseRecord, borrower, summary, payments, promises, grievances } = details

  return (
    <div className="space-y-5">
      <button className={button} onClick={() => navigate('/borrower/loans')}>
        <ChevronLeft size={16} /> Back to My Loans
      </button>

      <section className={`${panel} p-5`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-bold text-[#172033]">{caseRecord.case_reference}</h2>
              <Badge tone={caseStatusTone(caseRecord.case_status)}>
                {formatCaseLabel(caseRecord.case_status)}
              </Badge>
            </div>
            <p className={`text-sm ${muted}`}>
              Loan Account: {caseRecord.loan_account_number} · Borrower: {borrower.full_name}
            </p>
            <p className="flex items-center gap-1.5 text-sm text-[#344054]">
              <Info size={15} className="shrink-0 text-[#08776b]" />
              <span>
                {STATUS_EXPLANATION[caseRecord.case_status] ||
                  'Your loan repayment record is active.'}
              </span>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {!['resolved', 'closed'].includes(caseRecord.case_status) && (
              <button
                className={primary}
                onClick={() => navigate(`/borrower/payments?caseId=${caseRecord.id}`)}
              >
                Pay / Promise to Pay
              </button>
            )}
            <button
              className={button}
              onClick={() => navigate(`/borrower/grievances?caseId=${caseRecord.id}`)}
            >
              Submit Grievance
            </button>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <section className={`${panel} p-4`}>
          <p className={`text-xs ${muted}`}>Outstanding Balance</p>
          <p className="mt-1 text-xl font-bold text-[#172033]">
            {money(Number(caseRecord.outstanding_amount || 0))}
          </p>
        </section>
        <section className={`${panel} p-4`}>
          <p className={`text-xs ${muted}`}>Current Due Amount</p>
          <p className="mt-1 text-xl font-bold text-[#172033]">
            {money(Number(caseRecord.due_amount || 0))}
          </p>
        </section>
        <section className={`${panel} p-4`}>
          <p className={`text-xs ${muted}`}>Confirmed Paid</p>
          <p className="mt-1 text-xl font-bold text-[#08776b]">{money(summary.totalConfirmedPaid)}</p>
          {summary.pendingPaymentsCount > 0 && (
            <p className={`text-xs ${muted}`}>
              {money(summary.unconfirmedPaymentsAmount)} awaiting verification
            </p>
          )}
        </section>
        <section className={`${panel} p-4`}>
          <p className={`text-xs ${muted}`}>Overdue / Next Date</p>
          <p className="mt-1 text-xl font-bold text-[#172033]">
            {caseRecord.overdue_days > 0 ? `${caseRecord.overdue_days}d overdue` : 'Current'}
          </p>
          <p className={`text-xs ${muted}`}>
            {caseRecord.next_followup_at
              ? `Next update: ${formatShortDate(caseRecord.next_followup_at)}`
              : 'No date set'}
          </p>
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className={`${panel} p-5`}>
          <Heading title="Payment History" />
          {payments.length === 0 ? (
            <p className={`mt-4 ${muted}`}>No payments recorded on this loan yet.</p>
          ) : (
            <div className="mt-4 space-y-2.5">
              {payments.map((pay) => (
                <div
                  key={pay.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#edf0f4] p-3"
                >
                  <div>
                    <p className="font-semibold text-[#172033]">
                      {money(Number(pay.amount || 0))} · {pay.payment_method.toUpperCase()}
                    </p>
                    <p className={`text-xs ${muted}`}>
                      Ref: {pay.transaction_reference} · {formatDateTime(pay.paid_at || pay.created_at)}
                    </p>
                  </div>
                  <Badge tone={pay.verified_by_gateway ? 0 : 2}>
                    {pay.verified_by_gateway ? 'Confirmed' : formatCaseLabel(pay.payment_status)}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className={`${panel} p-5`}>
          <Heading title="Promises to Pay & Grievances" />
          {promises.length === 0 && grievances.length === 0 ? (
            <p className={`mt-4 ${muted}`}>No promises or grievances on this loan.</p>
          ) : (
            <div className="mt-4 space-y-3">
              {promises.map((p) => (
                <div key={p.id} className="rounded-lg border border-[#edf0f4] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#172033]">
                      Promise {money(Number(p.promised_amount || 0))} · Due {formatShortDate(p.promised_date)}
                    </span>
                    <Badge tone={p.status === 'fulfilled' ? 0 : p.status === 'missed' ? 3 : 2}>
                      {formatCaseLabel(p.status)}
                    </Badge>
                  </div>
                  {p.missed_reason && (
                    <p className={`mt-1 text-xs ${muted}`}>Note: {p.missed_reason}</p>
                  )}
                </div>
              ))}

              {grievances.map((g) => (
                <div key={g.id} className="rounded-lg border border-[#edf0f4] bg-[#f8fafc] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#172033]">
                      Grievance: {formatCaseLabel(g.category)}
                    </span>
                    <Badge tone={['resolved', 'rejected'].includes(g.status) ? 0 : 3}>
                      {formatCaseLabel(g.status)}
                    </Badge>
                  </div>
                  <p className="mt-1 text-sm text-[#344054]">{g.description}</p>
                  {g.resolution_notes && (
                    <p className="mt-1 text-xs font-medium text-[#08685e]">
                      Resolution: {g.resolution_notes}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

