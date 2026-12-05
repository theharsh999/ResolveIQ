import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AlertCircle, CheckCircle2, Info, RefreshCw } from 'lucide-react'
import { Badge } from '@/components/common/Badge'
import { Heading } from '@/components/common/Heading'
import { api } from '@/services/api'
import type { BorrowerDashboardData, BorrowerPaymentItem } from '@/types/api'
import { formatCaseLabel, formatDateTime, formatShortDate } from '@/utils/caseFormat'
import { money } from '@/utils/format'
import { button, field, muted, panel, primary } from '@/utils/styles'

const PAYMENT_METHODS = [
  ['upi', 'UPI'],
  ['netbanking', 'NetBanking'],
  ['bank_transfer', 'NEFT / IMPS Bank Transfer'],
  ['card', 'Debit / Credit Card'],
] as const

export function BorrowerPayments() {
  const [searchParams] = useSearchParams()
  const preselectedCase = searchParams.get('caseId') || ''

  const [dashboard, setDashboard] = useState<BorrowerDashboardData | null>(null)
  const [allPayments, setAllPayments] = useState<BorrowerPaymentItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [payCaseId, setPayCaseId] = useState('')
  const [payAmount, setPayAmount] = useState('')
  const [payMethod, setPayMethod] = useState('upi')
  const [paySubmitting, setPaySubmitting] = useState(false)
  const [payFeedback, setPayFeedback] = useState<{ ok: boolean; text: string } | null>(null)

  const [ptpCaseId, setPtpCaseId] = useState('')
  const [ptpAmount, setPtpAmount] = useState('')
  const [ptpDate, setPtpDate] = useState('')
  const [ptpSubmitting, setPtpSubmitting] = useState(false)
  const [ptpFeedback, setPtpFeedback] = useState<{ ok: boolean; text: string } | null>(null)

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), [])

  const loadData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [dashRes, payRes] = await Promise.all([
        api.borrowers.myDashboard(),
        api.payments.list('?limit=50'),
      ])
      setDashboard(dashRes.data)
      setAllPayments(payRes.data || [])

      const eligible = dashRes.data.cases.filter((c) => !['resolved', 'closed'].includes(c.case_status))
      const initialId =
        (preselectedCase && eligible.some((c) => c.id === preselectedCase) ? preselectedCase : '') ||
        eligible[0]?.id ||
        ''
      setPayCaseId((curr) => curr || initialId)
      setPtpCaseId((curr) => curr || initialId)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load payment and promise details')
    } finally {
      setLoading(false)
    }
  }, [preselectedCase])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const eligibleCases = useMemo(
    () => (dashboard?.cases || []).filter((c) => !['resolved', 'closed'].includes(c.case_status)),
    [dashboard],
  )
  const selectedPayCase = eligibleCases.find((c) => c.id === payCaseId)
  const selectedPtpCase = eligibleCases.find((c) => c.id === ptpCaseId)

  const handleInitiatePayment = async (e: FormEvent) => {
    e.preventDefault()
    if (paySubmitting || !payCaseId) return
    const num = Number(payAmount)
    if (!Number.isFinite(num) || num <= 0) {
      setPayFeedback({ ok: false, text: 'Enter a positive payment amount.' })
      return
    }
    if (selectedPayCase && num > Number(selectedPayCase.outstanding_amount || 0)) {
      setPayFeedback({ ok: false, text: 'Payment amount cannot exceed your outstanding balance.' })
      return
    }

    setPaySubmitting(true)
    setPayFeedback(null)
    try {
      const res = await api.payments.initiate({
        case_id: payCaseId,
        amount: num,
        payment_method: payMethod,
      })
      setPayAmount('')
      setPayFeedback({
        ok: true,
        text: `Request recorded (Ref: ${res.data.payment.transaction_reference}). Status: initiated — awaiting payment verification.`,
      })
      await loadData()
    } catch (err) {
      setPayFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to submit payment request',
      })
    } finally {
      setPaySubmitting(false)
    }
  }

  const handleCreatePromise = async (e: FormEvent) => {
    e.preventDefault()
    if (ptpSubmitting || !ptpCaseId) return
    const num = Number(ptpAmount)
    if (!Number.isFinite(num) || num <= 0) {
      setPtpFeedback({ ok: false, text: 'Enter a positive promised amount.' })
      return
    }
    if (selectedPtpCase && num > Number(selectedPtpCase.outstanding_amount || 0)) {
      setPtpFeedback({ ok: false, text: 'Promised amount cannot exceed the outstanding balance.' })
      return
    }
    if (!ptpDate || ptpDate < todayIso) {
      setPtpFeedback({ ok: false, text: 'Select today or a future date for your promise to pay.' })
      return
    }

    setPtpSubmitting(true)
    setPtpFeedback(null)
    try {
      await api.cases.addPromise(ptpCaseId, {
        promised_amount: num,
        promised_date: ptpDate,
      })
      setPtpAmount('')
      setPtpDate('')
      setPtpFeedback({
        ok: true,
        text: 'Promise-to-pay submitted and shared with your recovery team.',
      })
      await loadData()
    } catch (err) {
      setPtpFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to record promise to pay',
      })
    } finally {
      setPtpSubmitting(false)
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

  if (error || !dashboard) {
    return (
      <section className={`${panel} space-y-4 p-5`}>
        <div role="alert" className="flex items-center gap-2 text-[#a32840]">
          <AlertCircle size={18} />
          <span className="font-semibold">{error || 'Failed to load payments'}</span>
        </div>
        <button className={button} onClick={() => void loadData()}>
          <RefreshCw size={15} /> Retry
        </button>
      </section>
    )
  }

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-2 rounded-xl border border-[#f5dfa6] bg-[#fffcf2] p-4 text-xs text-[#69440a]">
        <Info size={16} className="mt-0.5 shrink-0" />
        <span>
          <b>Payment Gateway Disclosure:</b> No live payment gateway is integrated in this prototype. Payment requests submitted below record an <code>initiated</code> request (`verified_by_gateway = false`) for reconciliation and do not reduce confirmed balances until verified.
        </span>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className={`${panel} p-5`}>
          <Heading
            title="Submit Payment Request"
            description="Record an intended payment method and reference for reconciliation."
          />

          {eligibleCases.length === 0 ? (
            <p className={`mt-4 ${muted}`}>You have no active unpaid loan balances right now.</p>
          ) : (
            <form className="mt-4 space-y-3" onSubmit={handleInitiatePayment}>
              {payFeedback && (
                <div
                  role="alert"
                  className={`flex items-start gap-2 rounded-lg border p-3 text-xs ${
                    payFeedback.ok
                      ? 'border-[#a8d8ca] bg-[#eaf6f3] text-[#08685e]'
                      : 'border-[#f3c2c9] bg-[#fce9ea] text-[#a32840]'
                  }`}
                >
                  {payFeedback.ok ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
                  <span>{payFeedback.text}</span>
                </div>
              )}

              <label className="grid gap-1 font-semibold text-[#344054]">
                Loan Account
                <select
                  className={field}
                  value={payCaseId}
                  disabled={paySubmitting}
                  onChange={(e) => setPayCaseId(e.target.value)}
                >
                  {eligibleCases.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.case_reference} · Outstanding {money(Number(c.outstanding_amount || 0))}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1 font-semibold text-[#344054]">
                  Amount (₹) *
                  <input
                    type="number"
                    min="1"
                    max={selectedPayCase?.outstanding_amount || undefined}
                    step="0.01"
                    className={field}
                    value={payAmount}
                    disabled={paySubmitting}
                    placeholder={selectedPayCase ? `Up to ${selectedPayCase.outstanding_amount}` : 'Amount'}
                    onChange={(e) => setPayAmount(e.target.value)}
                    required
                  />
                </label>

                <label className="grid gap-1 font-semibold text-[#344054]">
                  Payment Method
                  <select
                    className={field}
                    value={payMethod}
                    disabled={paySubmitting}
                    onChange={(e) => setPayMethod(e.target.value)}
                  >
                    {PAYMENT_METHODS.map(([val, label]) => (
                      <option key={val} value={val}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="rounded-lg bg-[#f8fafc] p-3 text-xs text-[#546277]">
                <p className="font-semibold text-[#172033]">Payment Instructions</p>
                <p className="mt-1">
                  Transfer directly using your loan account reference ({selectedPayCase?.loan_account_number}) via UPI or NEFT/IMPS, then keep your generated transaction reference for confirmation.
                </p>
              </div>

              <div className="flex justify-end">
                <button type="submit" className={primary} disabled={paySubmitting}>
                  {paySubmitting ? 'Submitting...' : 'Create Payment Request'}
                </button>
              </div>
            </form>
          )}
        </section>

        <section className={`${panel} p-5`}>
          <Heading
            title="Create Promise to Pay"
            description="Schedule a repayment commitment date against your active loan."
          />

          {eligibleCases.length === 0 ? (
            <p className={`mt-4 ${muted}`}>No active cases eligible for a promise to pay.</p>
          ) : (
            <form className="mt-4 space-y-3" onSubmit={handleCreatePromise}>
              {ptpFeedback && (
                <div
                  role="alert"
                  className={`flex items-start gap-2 rounded-lg border p-3 text-xs ${
                    ptpFeedback.ok
                      ? 'border-[#a8d8ca] bg-[#eaf6f3] text-[#08685e]'
                      : 'border-[#f3c2c9] bg-[#fce9ea] text-[#a32840]'
                  }`}
                >
                  {ptpFeedback.ok ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
                  <span>{ptpFeedback.text}</span>
                </div>
              )}

              <label className="grid gap-1 font-semibold text-[#344054]">
                Loan Account
                <select
                  className={field}
                  value={ptpCaseId}
                  disabled={ptpSubmitting}
                  onChange={(e) => setPtpCaseId(e.target.value)}
                >
                  {eligibleCases.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.case_reference} · Due {money(Number(c.due_amount || 0))} / Outst.{' '}
                      {money(Number(c.outstanding_amount || 0))}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1 font-semibold text-[#344054]">
                  Promised Amount (₹) *
                  <input
                    type="number"
                    min="1"
                    max={selectedPtpCase?.outstanding_amount || undefined}
                    step="0.01"
                    className={field}
                    value={ptpAmount}
                    disabled={ptpSubmitting}
                    placeholder="e.g. 5000"
                    onChange={(e) => setPtpAmount(e.target.value)}
                    required
                  />
                </label>

                <label className="grid gap-1 font-semibold text-[#344054]">
                  Promised Date *
                  <input
                    type="date"
                    min={todayIso}
                    className={field}
                    value={ptpDate}
                    disabled={ptpSubmitting}
                    onChange={(e) => setPtpDate(e.target.value)}
                    required
                  />
                </label>
              </div>

              <p className={`text-xs ${muted}`}>
                One active promise is permitted per loan at a time. Status updates (`fulfilled`/`missed`) are confirmed by your recovery team once payment clears.
              </p>

              <div className="flex justify-end">
                <button type="submit" className={primary} disabled={ptpSubmitting}>
                  {ptpSubmitting ? 'Submitting...' : 'Submit Promise to Pay'}
                </button>
              </div>
            </form>
          )}
        </section>
      </div>

      <section className={`${panel} p-5`}>
        <Heading
          title={`My Active Promises (${dashboard.activePromises.length})`}
          description="Track active commitments submitted to ResolveIQ."
        />
        {dashboard.activePromises.length === 0 ? (
          <p className={`mt-4 ${muted}`}>No active promises to pay on your account.</p>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {dashboard.activePromises.map((p) => (
              <div key={p.id} className="rounded-lg border border-[#edf0f4] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#172033]">
                    {money(Number(p.promised_amount || 0))}
                  </span>
                  <Badge tone={2}>{formatCaseLabel(p.status)}</Badge>
                </div>
                <p className={`mt-1 text-xs ${muted}`}>
                  Promised Date: {formatShortDate(p.promised_date)}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className={`${panel} p-5`}>
        <Heading
          title={`Payment History (${allPayments.length})`}
          description={`Confirmed paid total: ${money(dashboard.kpis.totalConfirmedPaid)} · Awaiting verification: ${money(dashboard.kpis.pendingPaymentsAmount)}`}
        />
        {allPayments.length === 0 ? (
          <p className={`mt-4 ${muted}`}>No payment records found.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full whitespace-nowrap text-left">
              <thead className="border-y border-[#e3e8ef] bg-[#f8fafc] text-[#546277]">
                <tr>
                  {['Transaction Ref', 'Amount', 'Method', 'Verification', 'Status', 'Date'].map(
                    (h) => (
                      <th key={h} className="px-3 py-2.5 font-semibold first:pl-0">
                        {h}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {allPayments.map((pay) => (
                  <tr key={pay.id} className="border-b border-[#edf0f4] last:border-b-0">
                    <td className="px-3 py-2.5 pl-0 font-medium text-[#172033]">
                      {pay.transaction_reference}
                    </td>
                    <td className="px-3 py-2.5 font-semibold">{money(Number(pay.amount || 0))}</td>
                    <td className="px-3 py-2.5 uppercase">{pay.payment_method}</td>
                    <td className="px-3 py-2.5 text-xs">
                      {pay.verified_by_gateway ? 'Gateway Verified' : 'Awaiting Verification'}
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge tone={pay.verified_by_gateway ? 0 : 2}>
                        {formatCaseLabel(pay.payment_status)}
                      </Badge>
                    </td>
                    <td className={`px-3 py-2.5 ${muted}`}>
                      {formatDateTime(pay.paid_at || pay.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

