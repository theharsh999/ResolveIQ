import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { AlertCircle, ArrowUpRight, RefreshCw } from 'lucide-react'
import {
  CaseAssignmentPanel,
  CaseInteractionFormPanel,
  CasePromiseFormPanel,
  CaseWorkflowUpdatePanel,
} from '@/components/cases/CaseDetailWorkflowPanels'
import { Badge } from '@/components/common/Badge'
import { Heading } from '@/components/common/Heading'
import { useAuth } from '@/hooks/useAuth'
import { useRecoveryDemo } from '@/hooks/useRecoveryDemo'
import { api } from '@/services/api'
import type { AgentSummaryRecord, CaseDetailsData } from '@/types/api'
import {
  caseStatusTone,
  formatCaseLabel,
  formatDateTime,
  formatShortDate,
  priorityTone,
} from '@/utils/caseFormat'
import { formatRelativeTimestamp, money } from '@/utils/format'
import { button, field, muted, panel, primary } from '@/utils/styles'

type CaseTab = 'overview' | 'timeline' | 'promises_payments' | 'grievances_compliance'

function paymentBadgeTone(status: string, verified: boolean): number {
  if (status === 'confirmed' && verified) return 0
  if (['failed', 'refunded'].includes(status)) return 3
  return 2
}

export function CaseDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { user } = useAuth()
  const { setNotice } = useRecoveryDemo()

  const [details, setDetails] = useState<CaseDetailsData | null>(null)
  const [agents, setAgents] = useState<AgentSummaryRecord[]>([])
  const [tab, setTab] = useState<CaseTab>('overview')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [promiseBusyId, setPromiseBusyId] = useState<string | null>(null)
  const [missedReasons, setMissedReasons] = useState<Record<string, string>>({})
  const [promiseActionError, setPromiseActionError] = useState<string | null>(null)

  const reqIdRef = useRef(0)
  const isManagerOrAdmin = ['admin', 'manager'].includes(user?.role || '')
  const canMutateCase = ['admin', 'manager', 'agent'].includes(user?.role || '')

  const loadDetails = useCallback(async () => {
    if (!id) return
    const reqId = ++reqIdRef.current
    setLoading(true)
    setError(null)
    try {
      const res = await api.cases.getDetails(id)
      if (reqId !== reqIdRef.current) return
      setDetails(res.data)
    } catch (err) {
      if (reqId !== reqIdRef.current) return
      setDetails(null)
      setError(err instanceof Error ? err.message : 'Failed to load case details')
    } finally {
      if (reqId === reqIdRef.current) setLoading(false)
    }
  }, [id])

  useEffect(() => {
    setPromiseActionError(null)
    void loadDetails()
    return () => {
      reqIdRef.current += 1
    }
  }, [loadDetails])

  useEffect(() => {
    if (!isManagerOrAdmin) return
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
  }, [isManagerOrAdmin])

  const handleMutationSuccess = (message: string) => {
    setNotice(message)
    void loadDetails()
  }

  const handlePromiseStatusUpdate = async (
    promiseId: string,
    status: 'fulfilled' | 'missed' | 'cancelled',
  ) => {
    if (promiseBusyId) return
    setPromiseBusyId(promiseId)
    setPromiseActionError(null)
    try {
      await api.promises.update(promiseId, {
        status,
        missed_reason:
          status === 'missed' ? missedReasons[promiseId]?.trim() || undefined : undefined,
      })
      handleMutationSuccess(`Promise marked as ${status}.`)
    } catch (err) {
      setPromiseActionError(
        err instanceof Error ? err.message : 'Unable to update promise-to-pay status',
      )
    } finally {
      setPromiseBusyId(null)
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <div className={`${panel} h-32 animate-pulse p-5`} />
        <div className="grid gap-4 lg:grid-cols-2">
          <div className={`${panel} h-56 animate-pulse p-5`} />
          <div className={`${panel} h-56 animate-pulse p-5`} />
        </div>
      </div>
    )
  }

  if (error || !details) {
    return (
      <section className={`${panel} space-y-4 p-5`}>
        <div role="alert" className="flex items-center gap-2 text-[#a32840]">
          <AlertCircle size={18} />
          <span className="font-semibold">{error || 'Recovery case not found'}</span>
        </div>
        <div className="flex gap-2">
          <button className={button} onClick={() => void loadDetails()}>
            <RefreshCw size={15} /> Retry
          </button>
          <button className={button} onClick={() => navigate('/manager/cases')}>
            Return to Recovery Cases
          </button>
        </div>
      </section>
    )
  }

  const {
    caseRecord,
    borrower,
    assignedAgent,
    allowedStatusTransitions,
    summary,
    timeline,
    promises,
    payments,
    grievances,
    complianceAlerts,
    assignments,
  } = details

  const activeAssignment = assignments.find((a) => a.assignment_status === 'active')
  const unresolvedGrievances = grievances.filter((g) => ['open', 'investigating'].includes(g.status))
  const resolvedGrievances = grievances.filter((g) => ['resolved', 'rejected'].includes(g.status))
  const unresolvedAlerts = complianceAlerts.filter((a) => ['open', 'in_review'].includes(a.status))
  const resolvedAlerts = complianceAlerts.filter((a) => ['resolved', 'dismissed'].includes(a.status))

  const tabs: Array<{ id: CaseTab; label: string }> = [
    { id: 'overview', label: 'Overview & Workflow' },
    { id: 'timeline', label: `Timeline & Interactions (${timeline.length})` },
    { id: 'promises_payments', label: `Promises & Payments (${promises.length + payments.length})` },
    {
      id: 'grievances_compliance',
      label: `Grievances & Compliance (${grievances.length + complianceAlerts.length})`,
    },
  ]

  return (
    <div className="space-y-5">
      <section className={`${panel} p-5`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-bold text-[#172033]">{caseRecord.case_reference}</h2>
              <Badge tone={caseStatusTone(caseRecord.case_status)}>
                {formatCaseLabel(caseRecord.case_status)}
              </Badge>
              <Badge tone={priorityTone(caseRecord.priority)}>
                {formatCaseLabel(caseRecord.priority)} Priority
              </Badge>
              <Badge tone={1}>{formatCaseLabel(caseRecord.recovery_channel)}</Badge>
            </div>
            <p className={`mt-1 ${muted}`}>
              Loan Account: {caseRecord.loan_account_number} · Borrower:{' '}
              <button
                className="font-semibold text-[#08776b] hover:underline"
                onClick={() => navigate(`/manager/borrowers/${borrower.id}`)}
              >
                {borrower.full_name}
              </button>{' '}
              · Last action {formatRelativeTimestamp(caseRecord.last_action_at)}
            </p>
          </div>
          <button
            className={button}
            onClick={() => navigate(`/manager/borrowers/${borrower.id}`)}
          >
            View Borrower Profile <ArrowUpRight size={15} />
          </button>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <section className={`${panel} p-4`}>
          <p className={`text-xs font-medium ${muted}`}>Outstanding Balance</p>
          <p className="mt-1 text-lg font-bold tracking-tight">
            {money(Number(caseRecord.outstanding_amount || 0))}
          </p>
          <p className={`mt-0.5 text-xs ${muted}`}>
            Due: {money(Number(caseRecord.due_amount || 0))}
          </p>
        </section>

        <section className={`${panel} p-4`}>
          <p className={`text-xs font-medium ${muted}`}>Confirmed Recovery</p>
          <p className="mt-1 text-lg font-bold tracking-tight">{money(summary.totalConfirmedPaid)}</p>
          <p className={`mt-0.5 text-xs ${muted}`}>
            {summary.pendingPaymentsCount > 0
              ? `${money(summary.unconfirmedPaymentsAmount)} awaiting verification`
              : 'No pending payments'}
          </p>
        </section>

        <section className={`${panel} p-4`}>
          <p className={`text-xs font-medium ${muted}`}>Overdue & Risk Score</p>
          <p className="mt-1 text-lg font-bold tracking-tight">
            {caseRecord.overdue_days}d · {caseRecord.risk_score}/100
          </p>
          <p className={`mt-0.5 text-xs ${muted}`}>Next: {formatDateTime(caseRecord.next_followup_at)}</p>
        </section>

        <section className={`${panel} p-4`}>
          <p className={`text-xs font-medium ${muted}`}>Assigned Agent</p>
          <p className="mt-1 text-lg font-bold tracking-tight">
            {assignedAgent?.profiles?.full_name || 'Unassigned'}
          </p>
          <p className={`mt-0.5 text-xs ${muted}`}>
            {assignedAgent
              ? `${assignedAgent.employee_code} · ${assignedAgent.availability_status}`
              : 'No active assignment'}
          </p>
        </section>

        <section className={`${panel} p-4`}>
          <p className={`text-xs font-medium ${muted}`}>Open Promises / Issues</p>
          <p className="mt-1 text-lg font-bold tracking-tight">
            {summary.activePromisesCount} active PTP
          </p>
          <p className={`mt-0.5 text-xs ${muted}`}>
            {summary.unresolvedGrievancesCount} open grievances · {summary.unresolvedComplianceAlertsCount} alerts
          </p>
        </section>
      </div>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Case detail sections">
        {tabs.map((item) => (
          <button
            key={item.id}
            role="tab"
            aria-selected={tab === item.id}
            className={tab === item.id ? primary : button}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className={`${panel} p-5`}>
            <Heading title="Case Overview" />
            <dl className="mt-4 grid grid-cols-2 gap-4 break-words">
              {[
                ['Case Reference', caseRecord.case_reference],
                ['Loan Account', caseRecord.loan_account_number],
                ['Outstanding Amount', money(Number(caseRecord.outstanding_amount || 0))],
                ['Due Amount', money(Number(caseRecord.due_amount || 0))],
                ['Overdue Days', `${caseRecord.overdue_days} days`],
                ['Risk Score', `${caseRecord.risk_score} / 100`],
                ['Recovery Channel', formatCaseLabel(caseRecord.recovery_channel)],
                ['Next Follow-up', formatDateTime(caseRecord.next_followup_at)],
                ['Case Created', formatShortDate(caseRecord.case_created_at)],
                ['Last Action', formatDateTime(caseRecord.last_action_at)],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className={`text-xs font-medium ${muted}`}>{label}</dt>
                  <dd className="mt-0.5 font-semibold text-[#172033]">{value}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-4 border-t border-[#edf0f4] pt-3">
              <p className={`text-xs font-medium ${muted}`}>Current Case Notes</p>
              <p className="mt-1 text-sm text-[#172033]">
                {caseRecord.notes || 'No operational notes recorded on this case yet.'}
              </p>
            </div>
          </section>

          <section className={`${panel} p-5`}>
            <Heading title="Borrower Context">
              <button
                className={button}
                onClick={() => navigate(`/manager/borrowers/${borrower.id}`)}
              >
                Open Borrower <ArrowUpRight size={14} />
              </button>
            </Heading>
            <dl className="mt-4 grid grid-cols-2 gap-4 break-words">
              {[
                ['Borrower Name', borrower.full_name],
                ['Reference ID', borrower.external_borrower_ref],
                ['City / State', `${borrower.city}, ${borrower.state}`],
                ['Preferred Language', borrower.preferred_language],
                ['Phone', borrower.phone],
                ['Email', borrower.email || '—'],
                ...(borrower.address_line ? [['Address', borrower.address_line]] : []),
                ['Borrower Status', formatCaseLabel(borrower.borrower_status)],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className={`text-xs font-medium ${muted}`}>{label}</dt>
                  <dd className="mt-0.5 font-semibold text-[#172033]">{value}</dd>
                </div>
              ))}
            </dl>

            {assignments.length > 0 && (
              <div className="mt-4 border-t border-[#edf0f4] pt-3">
                <p className={`text-xs font-semibold ${muted}`}>Recent Assignment History</p>
                <div className="mt-2 space-y-2">
                  {assignments.slice(0, 3).map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <span className="font-medium text-[#172033]">
                        {item.agents?.profiles?.full_name || item.agents?.employee_code || item.agent_id}
                        {item.reason ? ` · ${item.reason}` : ''}
                      </span>
                      <span className={muted}>
                        {formatCaseLabel(item.assignment_status)} · {formatShortDate(item.assigned_at)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {canMutateCase && (
            <CaseWorkflowUpdatePanel
              caseRecord={caseRecord}
              allowedStatusTransitions={allowedStatusTransitions}
              canEditManagerFields={isManagerOrAdmin}
              onSuccess={handleMutationSuccess}
            />
          )}

          {isManagerOrAdmin && (
            <CaseAssignmentPanel
              caseRecord={caseRecord}
              agents={agents}
              activeAssignment={activeAssignment}
              onSuccess={handleMutationSuccess}
            />
          )}
        </div>
      )}

      {tab === 'timeline' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className={`${panel} p-5`}>
            <Heading
              title="Case Timeline"
              description="Chronological log of interactions, promises, and payment events."
            />
            {timeline.length === 0 ? (
              <p className={`mt-4 ${muted}`}>No timeline events recorded for this case yet.</p>
            ) : (
              <div className="mt-4 divide-y divide-[#edf0f4]">
                {timeline.map((event, index) => {
                  const data = event.data
                  const isUnverifiedPayment =
                    event.eventType === 'payment' && !Boolean(data.verified_by_gateway)
                  return (
                    <div
                      key={`${event.eventType}-${String(data.id ?? index)}`}
                      className="py-3 first:pt-0 last:pb-0"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Badge tone={event.eventType === 'payment' ? 0 : event.eventType === 'promise_to_pay' ? 2 : 1}>
                            {formatCaseLabel(event.eventType)}
                          </Badge>
                          <span className="font-semibold text-[#172033]">
                            {event.eventType === 'interaction'
                              ? `${formatCaseLabel(String(data.interaction_type || 'interaction'))} via ${formatCaseLabel(String(data.channel || 'unknown'))}`
                              : event.eventType === 'promise_to_pay'
                                ? `Promised ${money(Number(data.promised_amount || 0))}`
                                : `Payment ${money(Number(data.amount || 0))} (${formatCaseLabel(String(data.payment_status || ''))})`}
                          </span>
                        </div>
                        <span className={`text-xs ${muted}`}>{formatDateTime(event.timestamp)}</span>
                      </div>

                      {event.eventType === 'interaction' && (
                        <p className={`mt-1 text-sm ${muted}`}>
                          {data.outcome ? `Outcome: ${String(data.outcome)} · ` : ''}
                          {String(data.notes || 'No notes provided')}
                        </p>
                      )}
                      {event.eventType === 'promise_to_pay' && (
                        <p className={`mt-1 text-sm ${muted}`}>
                          Due {formatShortDate(String(data.promised_date || ''))} · Status:{' '}
                          {formatCaseLabel(String(data.status || ''))}
                        </p>
                      )}
                      {event.eventType === 'payment' && (
                        <p className={`mt-1 text-sm ${muted}`}>
                          Ref: {String(data.transaction_reference || '—')} ·{' '}
                          {isUnverifiedPayment
                            ? 'Initiated / awaiting gateway verification (not confirmed recovery)'
                            : 'Verified by gateway'}
                        </p>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </section>

          {canMutateCase && (
            <CaseInteractionFormPanel caseId={caseRecord.id} onSuccess={handleMutationSuccess} />
          )}
        </div>
      )}

      {tab === 'promises_payments' && (
        <div className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <section className={`${panel} p-5`}>
              <Heading title="Promise-to-Pay Records" />
              {promiseActionError && (
                <div
                  role="alert"
                  className="mt-3 flex items-center gap-2 rounded-lg border border-[#f3c2c9] bg-[#fce9ea] p-3 text-sm text-[#a32840]"
                >
                  <AlertCircle size={16} />
                  <span>{promiseActionError}</span>
                </div>
              )}
              {promises.length === 0 ? (
                <p className={`mt-4 ${muted}`}>No promise-to-pay commitments recorded for this case.</p>
              ) : (
                <div className="mt-4 space-y-3">
                  {promises.map((p) => (
                    <div key={p.id} className="rounded-lg border border-[#edf0f4] p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="font-semibold text-[#172033]">
                            {money(Number(p.promised_amount || 0))} · Due {formatShortDate(p.promised_date)}
                          </p>
                          <p className={`text-xs ${muted}`}>
                            {p.fulfilled_at
                              ? `Fulfilled ${formatShortDate(p.fulfilled_at)}`
                              : p.missed_reason
                                ? `Missed reason: ${p.missed_reason}`
                                : `Created ${formatShortDate(p.created_at)}`}
                          </p>
                        </div>
                        <Badge
                          tone={
                            p.status === 'fulfilled' ? 0 : p.status === 'missed' ? 3 : p.status === 'active' ? 2 : 1
                          }
                        >
                          {formatCaseLabel(p.status)}
                        </Badge>
                      </div>

                      {canMutateCase && p.status === 'active' && (
                        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#edf0f4] pt-2.5">
                          <input
                            aria-label={`Missed reason for promise ${p.id}`}
                            className={`${field} h-9 flex-1 text-xs`}
                            placeholder="Optional reason if missed..."
                            value={missedReasons[p.id] || ''}
                            disabled={promiseBusyId === p.id}
                            onChange={(e) =>
                              setMissedReasons((prev) => ({ ...prev, [p.id]: e.target.value }))
                            }
                          />
                          <button
                            className="min-h-9 rounded-md border border-[#a8d8ca] bg-[#eaf6f3] px-2.5 text-xs font-semibold text-[#08685e]"
                            disabled={promiseBusyId === p.id}
                            onClick={() => void handlePromiseStatusUpdate(p.id, 'fulfilled')}
                          >
                            Fulfilled
                          </button>
                          <button
                            className="min-h-9 rounded-md border border-[#f3c2c9] bg-[#fce9ea] px-2.5 text-xs font-semibold text-[#a32840]"
                            disabled={promiseBusyId === p.id}
                            onClick={() => void handlePromiseStatusUpdate(p.id, 'missed')}
                          >
                            Missed
                          </button>
                          <button
                            className="min-h-9 rounded-md border border-[#dce3eb] px-2.5 text-xs font-semibold text-[#546277]"
                            disabled={promiseBusyId === p.id}
                            onClick={() => void handlePromiseStatusUpdate(p.id, 'cancelled')}
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            {canMutateCase && (
              <CasePromiseFormPanel caseId={caseRecord.id} onSuccess={handleMutationSuccess} />
            )}
          </div>

          <section className={`${panel} p-5`}>
            <Heading
              title="Case Payment History"
              description="Only gateway-verified confirmed payments count toward confirmed recovery."
            />
            {payments.length === 0 ? (
              <p className={`mt-4 ${muted}`}>No payment records linked to this case.</p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full whitespace-nowrap text-left">
                  <thead className="border-y border-[#e3e8ef] bg-[#f8fafc] text-[#546277]">
                    <tr>
                      {[
                        'Transaction Ref',
                        'Amount',
                        'Method',
                        'Gateway Verification',
                        'Status',
                        'Date',
                      ].map((h) => (
                        <th key={h} className="px-3 py-2.5 font-semibold first:pl-0">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {payments.map((pay) => (
                      <tr key={pay.id} className="border-b border-[#edf0f4] last:border-b-0">
                        <td className="px-3 py-2.5 pl-0 font-medium text-[#172033]">
                          {pay.transaction_reference}
                          {pay.gateway_reference && (
                            <span className={`block text-xs ${muted}`}>
                              GW: {pay.gateway_reference}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 font-semibold">{money(Number(pay.amount || 0))}</td>
                        <td className="px-3 py-2.5 uppercase">{pay.payment_method}</td>
                        <td className="px-3 py-2.5">
                          <span className={pay.verified_by_gateway ? 'font-semibold text-[#08776b]' : muted}>
                            {pay.verified_by_gateway ? 'Verified by Gateway' : 'Unverified / Pending'}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <Badge tone={paymentBadgeTone(pay.payment_status, pay.verified_by_gateway)}>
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
      )}

      {tab === 'grievances_compliance' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className={`${panel} p-5`}>
            <Heading
              title="Linked Grievances & Disputes"
              description={`${unresolvedGrievances.length} unresolved · ${resolvedGrievances.length} resolved`}
            />
            {grievances.length === 0 ? (
              <p className={`mt-4 ${muted}`}>No grievances filed for this case.</p>
            ) : (
              <div className="mt-4 space-y-4">
                {unresolvedGrievances.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-bold uppercase tracking-wide text-[#a32840]">
                      Unresolved Grievances ({unresolvedGrievances.length})
                    </p>
                    {unresolvedGrievances.map((g) => (
                      <div key={g.id} className="rounded-lg border border-[#f3c2c9] bg-[#fff8f8] p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#172033]">
                            {formatCaseLabel(g.category)}
                          </span>
                          <Badge tone={3}>{formatCaseLabel(g.status)}</Badge>
                        </div>
                        <p className="mt-1 text-sm text-[#344054]">{g.description}</p>
                        <p className={`mt-1 text-xs ${muted}`}>Filed {formatDateTime(g.created_at)}</p>
                      </div>
                    ))}
                  </div>
                )}

                {resolvedGrievances.length > 0 && (
                  <div className="space-y-2">
                    <p className={`text-xs font-bold uppercase tracking-wide ${muted}`}>
                      Resolved / Rejected ({resolvedGrievances.length})
                    </p>
                    {resolvedGrievances.map((g) => (
                      <div key={g.id} className="rounded-lg border border-[#edf0f4] p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#172033]">
                            {formatCaseLabel(g.category)}
                          </span>
                          <Badge tone={0}>{formatCaseLabel(g.status)}</Badge>
                        </div>
                        <p className={`mt-1 text-sm ${muted}`}>{g.description}</p>
                        {g.resolution_notes && (
                          <p className="mt-1 text-xs text-[#08685e]">Resolution: {g.resolution_notes}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>

          <section className={`${panel} p-5`}>
            <Heading
              title="Linked Compliance Alerts"
              description={`${unresolvedAlerts.length} unresolved · ${resolvedAlerts.length} resolved`}
            />
            {complianceAlerts.length === 0 ? (
              <p className={`mt-4 ${muted}`}>No compliance alerts recorded for this case.</p>
            ) : (
              <div className="mt-4 space-y-4">
                {unresolvedAlerts.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-bold uppercase tracking-wide text-[#9a630f]">
                      Unresolved Alerts ({unresolvedAlerts.length})
                    </p>
                    {unresolvedAlerts.map((a) => (
                      <div key={a.id} className="rounded-lg border border-[#f5dfa6] bg-[#fffcf2] p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-[#172033]">{a.alert_type}</span>
                          <div className="flex items-center gap-1.5">
                            <Badge tone={priorityTone(a.severity)}>{formatCaseLabel(a.severity)}</Badge>
                            <Badge tone={2}>{formatCaseLabel(a.status)}</Badge>
                          </div>
                        </div>
                        <p className="mt-1 text-sm text-[#344054]">{a.description}</p>
                        <p className={`mt-1 text-xs ${muted}`}>Raised {formatDateTime(a.created_at)}</p>
                      </div>
                    ))}
                  </div>
                )}

                {resolvedAlerts.length > 0 && (
                  <div className="space-y-2">
                    <p className={`text-xs font-bold uppercase tracking-wide ${muted}`}>
                      Resolved / Dismissed ({resolvedAlerts.length})
                    </p>
                    {resolvedAlerts.map((a) => (
                      <div key={a.id} className="rounded-lg border border-[#edf0f4] p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-[#172033]">{a.alert_type}</span>
                          <Badge tone={0}>{formatCaseLabel(a.status)}</Badge>
                        </div>
                        <p className={`mt-1 text-sm ${muted}`}>{a.description}</p>
                        {a.resolution_notes && (
                          <p className="mt-1 text-xs text-[#08685e]">Resolution: {a.resolution_notes}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  )
}
