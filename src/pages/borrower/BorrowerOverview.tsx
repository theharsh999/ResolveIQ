import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  CreditCard,
  Handshake,
  Info,
  Languages,
  MessageSquareWarning,
  RefreshCw,
} from 'lucide-react'
import { Badge } from '@/components/common/Badge'
import { Heading } from '@/components/common/Heading'
import { api } from '@/services/api'
import type { BorrowerDashboardData } from '@/types/api'
import { caseStatusTone, formatCaseLabel, formatShortDate } from '@/utils/caseFormat'
import { money } from '@/utils/format'
import { button, muted, panel, primary } from '@/utils/styles'

export function BorrowerOverview() {
  const navigate = useNavigate()
  const [data, setData] = useState<BorrowerDashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadDashboard = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await api.borrowers.myDashboard()
      setData(res.data)
    } catch (err) {
      setData(null)
      setError(err instanceof Error ? err.message : 'Unable to load your repayment overview')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadDashboard()
  }, [loadDashboard])

  if (loading) {
    return (
      <div className="space-y-4">
        <div className={`${panel} h-28 animate-pulse p-5`} />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className={`${panel} h-24 animate-pulse p-4`} />
          ))}
        </div>
      </div>
    )
  }

  if (error || !data) {
    return (
      <section className={`${panel} space-y-4 p-5`}>
        <div role="alert" className="flex items-center gap-2 text-[#a32840]">
          <AlertCircle size={18} />
          <span className="font-semibold">{error || 'Unable to load borrower overview'}</span>
        </div>
        <button className={button} onClick={() => void loadDashboard()}>
          <RefreshCw size={15} /> Retry
        </button>
      </section>
    )
  }

  const { borrower, kpis, cases, recentPayments, activePromises, reminders, assistance } = data

  return (
    <div className="space-y-5">
      <section className={`${panel} p-5`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-bold text-[#172033]">
                {assistance.languageGuidance.greeting}, {borrower.full_name}
              </h2>
              <Badge tone={0}>Ref: {borrower.external_borrower_ref}</Badge>
              <Badge tone={1}>
                <span className="inline-flex items-center gap-1">
                  <Languages size={12} /> {borrower.preferred_language}
                </span>
              </Badge>
            </div>
            <p className="text-sm text-[#344054]">
              {assistance.languageGuidance.borrowerWelcome}
            </p>
            <p className={`text-xs ${muted}`}>
              Welcome message shown in {borrower.preferred_language} using a static template (not AI-translated).
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className={primary} onClick={() => navigate('/borrower/payments')}>
              Payments & Promise to Pay <ArrowRight size={15} />
            </button>
            <button className={button} onClick={() => navigate('/borrower/grievances')}>
              Report Issue
            </button>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <section className={`${panel} p-4`}>
          <div className="flex items-center justify-between">
            <p className={`text-xs font-medium ${muted}`}>Total Outstanding</p>
            <CreditCard size={15} className="text-[#08776b]" />
          </div>
          <p className="mt-1.5 text-2xl font-bold text-[#172033]">{money(kpis.totalOutstanding)}</p>
          <p className={`mt-1 text-xs ${muted}`}>
            Currently due: {money(kpis.totalDue)} · {kpis.activeCasesCount} active loan(s)
          </p>
        </section>

        <section className={`${panel} p-4`}>
          <div className="flex items-center justify-between">
            <p className={`text-xs font-medium ${muted}`}>Confirmed Paid</p>
            <CheckCircle2 size={15} className="text-[#08776b]" />
          </div>
          <p className="mt-1.5 text-2xl font-bold text-[#172033]">{money(kpis.totalConfirmedPaid)}</p>
          <p className={`mt-1 text-xs ${muted}`}>
            {kpis.pendingPaymentsCount > 0
              ? `${money(kpis.pendingPaymentsAmount)} awaiting verification`
              : 'No pending verifications'}
          </p>
        </section>

        <section className={`${panel} p-4`}>
          <div className="flex items-center justify-between">
            <p className={`text-xs font-medium ${muted}`}>Next Due / Action Date</p>
            <Calendar size={15} className="text-[#08776b]" />
          </div>
          <p className="mt-1.5 text-xl font-bold text-[#172033]">
            {kpis.nextDueDate ? formatShortDate(kpis.nextDueDate) : 'Not scheduled'}
          </p>
          <p className={`mt-1 text-xs ${muted}`}>
            {kpis.activePromisesCount > 0
              ? `${kpis.activePromisesCount} active promise(s)`
              : 'No active promise scheduled'}
          </p>
        </section>

        <section className={`${panel} p-4`}>
          <div className="flex items-center justify-between">
            <p className={`text-xs font-medium ${muted}`}>Open Grievances</p>
            <MessageSquareWarning size={15} className={kpis.openGrievancesCount > 0 ? 'text-[#a32840]' : 'text-[#08776b]'} />
          </div>
          <p className="mt-1.5 text-2xl font-bold text-[#172033]">{kpis.openGrievancesCount}</p>
          <p className={`mt-1 text-xs ${muted}`}>
            {kpis.activePromisesAmount > 0
              ? `${money(kpis.activePromisesAmount)} promised`
              : 'Support & dispute tickets'}
          </p>
        </section>
      </div>

      <section className={`${panel} p-5`}>
        <Heading
          title="Recommended Next Steps"
          description="Clear, rule-based guidance tailored to your current repayment status."
        >
          <Badge tone={1}>Rule-Based Guidance · No LLM Executed</Badge>
        </Heading>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {assistance.steps.map((step) => (
            <div key={step.id} className="rounded-xl border border-[#b7ded5] bg-[#eaf6f3] p-4">
              <p className="font-bold text-[#172033]">{step.title}</p>
              <p className="mt-1 text-sm text-[#344054]">{step.message}</p>
              <button
                className={`${button} mt-3`}
                onClick={() =>
                  navigate(
                    step.actionType === 'grievances'
                      ? '/borrower/grievances'
                      : '/borrower/payments',
                  )
                }
              >
                {step.actionLabel}
              </button>
            </div>
          ))}
        </div>
        <p className={`mt-3 flex items-center gap-1.5 text-xs ${muted}`}>
          <Info size={14} className="shrink-0 text-[#08776b]" />
          <span>{assistance.supportNotice}</span>
        </p>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className={`${panel} p-5`}>
          <Heading title="My Loans & Recovery Accounts">
            <button className={button} onClick={() => navigate('/borrower/loans')}>
              View All ({cases.length})
            </button>
          </Heading>
          {cases.length === 0 ? (
            <p className={`mt-4 ${muted}`}>No loan accounts linked to your profile yet.</p>
          ) : (
            <div className="mt-4 space-y-3">
              {cases.map((c) => (
                <div
                  key={c.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#edf0f4] p-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-[#172033]">{c.case_reference}</span>
                      <Badge tone={caseStatusTone(c.case_status)}>{formatCaseLabel(c.case_status)}</Badge>
                    </div>
                    <p className={`mt-0.5 text-xs ${muted}`}>
                      Account {c.loan_account_number} · Due {money(Number(c.due_amount || 0))} ·{' '}
                      {c.overdue_days > 0 ? `${c.overdue_days} days overdue` : 'Current'}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-[#172033]">
                      {money(Number(c.outstanding_amount || 0))}
                    </p>
                    <button
                      className="text-xs font-semibold text-[#08776b] hover:underline"
                      onClick={() => navigate(`/borrower/loans/${c.id}`)}
                    >
                      Loan Details →
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className={`${panel} p-5`}>
          <Heading title="Reminders & Recent Payments">
            <button className={button} onClick={() => navigate('/borrower/profile')}>
              All Notifications
            </button>
          </Heading>
          {reminders.length === 0 && recentPayments.length === 0 && activePromises.length === 0 ? (
            <p className={`mt-4 ${muted}`}>No upcoming repayment reminders or payments recorded yet.</p>
          ) : (
            <div className="mt-4 space-y-3">
              {reminders.map((r) => (
                <div key={r.id} className="rounded-lg border border-[#edf0f4] bg-[#f8fafc] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#172033]">{r.title}</span>
                    <Badge tone={r.type === 'overdue' ? 3 : 2}>{formatCaseLabel(r.type)}</Badge>
                  </div>
                  <p className={`mt-1 text-xs ${muted}`}>{r.detail}</p>
                </div>
              ))}

              {recentPayments.slice(0, 3).map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-2 rounded-lg border border-[#edf0f4] p-3">
                  <div>
                    <p className="text-sm font-semibold text-[#172033]">
                      Payment {money(Number(p.amount || 0))} ({p.payment_method.toUpperCase()})
                    </p>
                    <p className={`text-xs ${muted}`}>Ref: {p.transaction_reference}</p>
                  </div>
                  <Badge tone={p.verified_by_gateway ? 0 : 2}>
                    {p.verified_by_gateway ? 'Confirmed' : formatCaseLabel(p.payment_status)}
                  </Badge>
                </div>
              ))}

              {activePromises.length > 0 && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-[#a8d8ca] bg-[#eaf6f3] p-3">
                  <div className="flex items-center gap-2 text-sm text-[#08685e]">
                    <Handshake size={16} />
                    <span className="font-semibold">
                      {activePromises.length} active promise(s) totaling {money(kpis.activePromisesAmount)}
                    </span>
                  </div>
                  <button
                    className="text-xs font-semibold text-[#08685e] underline"
                    onClick={() => navigate('/borrower/payments')}
                  >
                    View
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

