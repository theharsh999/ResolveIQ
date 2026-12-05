import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { AlertCircle, ChevronLeft, RefreshCw } from 'lucide-react'
import { CaseAssistantCard } from '@/components/agent/CaseAssistantCard'
import {
  CaseInteractionFormPanel,
  CasePromiseFormPanel,
  CaseWorkflowUpdatePanel,
} from '@/components/cases/CaseDetailWorkflowPanels'
import { Badge } from '@/components/common/Badge'
import { Heading } from '@/components/common/Heading'
import { api } from '@/services/api'
import type { CaseAssistantData, CaseDetailsData, VoiceNoteRecord } from '@/types/api'
import {
  caseStatusTone,
  formatCaseLabel,
  formatDateTime,
  formatShortDate,
  priorityTone,
} from '@/utils/caseFormat'
import { formatRelativeTimestamp, money } from '@/utils/format'
import { button, field, muted, panel, primary } from '@/utils/styles'

type AgentCaseTab = 'overview' | 'assistant' | 'timeline' | 'promises_payments' | 'grievances_alerts' | 'voice'

export function AgentCaseDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()

  const [details, setDetails] = useState<CaseDetailsData | null>(null)
  const [assistant, setAssistant] = useState<CaseAssistantData | null>(null)
  const [voiceNotes, setVoiceNotes] = useState<VoiceNoteRecord[]>([])
  const [tab, setTab] = useState<AgentCaseTab>('overview')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const [promiseBusyId, setPromiseBusyId] = useState<string | null>(null)
  const [missedReasons, setMissedReasons] = useState<Record<string, string>>({})
  const [promiseError, setPromiseError] = useState<string | null>(null)

  const reqIdRef = useRef(0)

  const loadWorkspace = useCallback(async () => {
    if (!id) return
    const reqId = ++reqIdRef.current
    setLoading(true)
    setError(null)
    try {
      const [detailsRes, assistantRes, voiceRes] = await Promise.all([
        api.cases.getDetails(id),
        api.cases.assistant(id),
        api.cases.voiceNotes(id),
      ])
      if (reqId !== reqIdRef.current) return
      setDetails(detailsRes.data)
      setAssistant(assistantRes.data)
      setVoiceNotes(voiceRes.data || [])
    } catch (err) {
      if (reqId !== reqIdRef.current) return
      setDetails(null)
      setAssistant(null)
      setError(err instanceof Error ? err.message : 'Unable to load assigned case workspace')
    } finally {
      if (reqId === reqIdRef.current) setLoading(false)
    }
  }, [id])

  useEffect(() => {
    setNotice(null)
    setPromiseError(null)
    void loadWorkspace()
    return () => {
      reqIdRef.current += 1
    }
  }, [loadWorkspace])

  const handleMutationSuccess = (message: string) => {
    setNotice(message)
    void loadWorkspace()
  }

  const handlePromiseStatus = async (
    promiseId: string,
    status: 'fulfilled' | 'missed' | 'cancelled',
  ) => {
    if (promiseBusyId) return
    setPromiseBusyId(promiseId)
    setPromiseError(null)
    try {
      await api.promises.update(promiseId, {
        status,
        missed_reason:
          status === 'missed' ? missedReasons[promiseId]?.trim() || undefined : undefined,
      })
      handleMutationSuccess(`Promise-to-pay marked as ${status}.`)
    } catch (err) {
      setPromiseError(err instanceof Error ? err.message : 'Unable to update promise status')
    } finally {
      setPromiseBusyId(null)
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <div className={`${panel} h-28 animate-pulse p-5`} />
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
          <span className="font-semibold">{error || 'Assigned case not found'}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className={button} onClick={() => void loadWorkspace()}>
            <RefreshCw size={15} /> Retry
          </button>
          <button className={button} onClick={() => navigate('/agent/cases')}>
            <ChevronLeft size={15} /> Return to My Cases
          </button>
        </div>
      </section>
    )
  }

  const {
    caseRecord,
    borrower,
    allowedStatusTransitions,
    summary,
    timeline,
    promises,
    payments,
    grievances,
    complianceAlerts,
  } = details

  const tabs: Array<{ id: AgentCaseTab; label: string }> = [
    { id: 'overview', label: 'Overview & Status' },
    { id: 'assistant', label: 'AI Assistant' },
    { id: 'timeline', label: `Log & Timeline (${timeline.length})` },
    { id: 'promises_payments', label: `Promises & Payments (${promises.length + payments.length})` },
    { id: 'grievances_alerts', label: `Grievances & Alerts (${grievances.length + complianceAlerts.length})` },
    { id: 'voice', label: `Voice (${voiceNotes.length})` },
  ]

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button className={button} onClick={() => navigate('/agent/cases')}>
          <ChevronLeft size={16} /> Back to My Cases
        </button>
      </div>

      {notice && (
        <div
          role="status"
          className="flex items-center justify-between rounded-lg border border-[#a8d8ca] bg-[#eaf6f3] px-4 py-2.5 text-sm font-semibold text-[#08685e]"
        >
          <span>{notice}</span>
          <button className="text-xs underline" onClick={() => setNotice(null)}>
            Dismiss
          </button>
        </div>
      )}

      <section className={`${panel} p-5`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-bold text-[#172033]">{caseRecord.case_reference}</h2>
              <Badge tone={caseStatusTone(caseRecord.case_status)}>
                {formatCaseLabel(caseRecord.case_status)}
              </Badge>
              <Badge tone={priorityTone(caseRecord.priority)}>
                {formatCaseLabel(caseRecord.priority)}
              </Badge>
            </div>
            <p className={`mt-1 text-sm ${muted}`}>
              {borrower.full_name} · Loan: {caseRecord.loan_account_number} · Last action{' '}
              {formatRelativeTimestamp(caseRecord.last_action_at)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-lg font-bold text-[#172033]">
              {money(Number(caseRecord.outstanding_amount || 0))}
            </p>
            <p className={`text-xs ${muted}`}>
              Due {money(Number(caseRecord.due_amount || 0))} · {caseRecord.overdue_days}d DPD · Risk{' '}
              {caseRecord.risk_score}/100
            </p>
          </div>
        </div>
      </section>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Agent case sections">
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
            <Heading
              title="Borrower & Case Context"
              description="Contact info is masked according to agent privacy policy."
            />
            <dl className="mt-4 grid grid-cols-2 gap-4 break-words">
              {[
                ['Borrower Name', borrower.full_name],
                ['Preferred Language', borrower.preferred_language],
                ['Phone (Masked)', borrower.phone],
                ['Email (Masked)', borrower.email || '—'],
                ['City / State', `${borrower.city}, ${borrower.state}`],
                ['Channel', formatCaseLabel(caseRecord.recovery_channel)],
                ['Next Follow-up', formatDateTime(caseRecord.next_followup_at)],
                ['Confirmed Recovery', money(summary.totalConfirmedPaid)],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className={`text-xs font-medium ${muted}`}>{k}</dt>
                  <dd className="mt-0.5 font-semibold text-[#172033]">{v}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-4 border-t border-[#edf0f4] pt-3">
              <p className={`text-xs font-medium ${muted}`}>Internal Case Notes</p>
              <p className="mt-1 text-sm text-[#172033]">
                {caseRecord.notes || 'No internal case notes recorded yet.'}
              </p>
            </div>
          </section>

          <CaseWorkflowUpdatePanel
            caseRecord={caseRecord}
            allowedStatusTransitions={allowedStatusTransitions}
            canEditManagerFields={false}
            onSuccess={handleMutationSuccess}
          />
        </div>
      )}

      {tab === 'assistant' && assistant && <CaseAssistantCard guidance={assistant} />}

      {tab === 'timeline' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <CaseInteractionFormPanel caseId={caseRecord.id} onSuccess={handleMutationSuccess} />

          <section className={`${panel} p-5`}>
            <Heading title="Interaction & Activity History" />
            {timeline.length === 0 ? (
              <p className={`mt-4 ${muted}`}>No timeline events recorded yet.</p>
            ) : (
              <div className="mt-4 divide-y divide-[#edf0f4]">
                {timeline.map((event, idx) => {
                  const item = event.data
                  return (
                    <div key={`${event.eventType}-${String(item.id ?? idx)}`} className="py-3 first:pt-0 last:pb-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Badge tone={event.eventType === 'payment' ? 0 : event.eventType === 'promise_to_pay' ? 2 : 1}>
                          {formatCaseLabel(event.eventType)}
                        </Badge>
                        <span className={`text-xs ${muted}`}>{formatDateTime(event.timestamp)}</span>
                      </div>
                      <p className="mt-1 text-sm font-semibold text-[#172033]">
                        {event.eventType === 'interaction'
                          ? `${formatCaseLabel(String(item.interaction_type || ''))} (${formatCaseLabel(String(item.channel || ''))})`
                          : event.eventType === 'promise_to_pay'
                            ? `Promise ${money(Number(item.promised_amount || 0))} · ${formatCaseLabel(String(item.status || ''))}`
                            : `Payment ${money(Number(item.amount || 0))} · ${formatCaseLabel(String(item.payment_status || ''))}`}
                      </p>
                      {event.eventType === 'interaction' && (
                        <p className={`mt-1 text-xs ${muted}`}>
                          {item.outcome ? `Outcome: ${String(item.outcome)} · ` : ''}
                          {String(item.notes || 'No notes')}
                        </p>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {tab === 'promises_payments' && (
        <div className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <section className={`${panel} p-5`}>
              <Heading title="Promise-to-Pay Tracking" />
              {promiseError && (
                <div role="alert" className="mt-3 rounded-lg border border-[#f3c2c9] bg-[#fce9ea] p-3 text-sm text-[#a32840]">
                  {promiseError}
                </div>
              )}
              {promises.length === 0 ? (
                <p className={`mt-4 ${muted}`}>No promises recorded for this case.</p>
              ) : (
                <div className="mt-4 space-y-3">
                  {promises.map((p) => (
                    <div key={p.id} className="rounded-lg border border-[#edf0f4] p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="font-semibold text-[#172033]">
                            {money(Number(p.promised_amount || 0))} · Due {formatShortDate(p.promised_date)}
                          </p>
                          <p className={`text-xs ${muted}`}>
                            {p.fulfilled_at
                              ? `Fulfilled ${formatShortDate(p.fulfilled_at)}`
                              : p.missed_reason
                                ? `Missed: ${p.missed_reason}`
                                : `Created ${formatShortDate(p.created_at)}`}
                          </p>
                        </div>
                        <Badge tone={p.status === 'fulfilled' ? 0 : p.status === 'missed' ? 3 : 2}>
                          {formatCaseLabel(p.status)}
                        </Badge>
                      </div>
                      {p.status === 'active' && (
                        <div className="mt-2.5 flex flex-wrap gap-2 border-t border-[#edf0f4] pt-2.5">
                          <input
                            aria-label={`Missed reason ${p.id}`}
                            className={`${field} h-9 flex-1 text-xs`}
                            placeholder="Reason if missed..."
                            value={missedReasons[p.id] || ''}
                            disabled={promiseBusyId === p.id}
                            onChange={(e) =>
                              setMissedReasons((prev) => ({ ...prev, [p.id]: e.target.value }))
                            }
                          />
                          <button
                            className="min-h-9 rounded-md border border-[#a8d8ca] bg-[#eaf6f3] px-2.5 text-xs font-semibold text-[#08685e]"
                            disabled={promiseBusyId === p.id}
                            onClick={() => void handlePromiseStatus(p.id, 'fulfilled')}
                          >
                            Fulfilled
                          </button>
                          <button
                            className="min-h-9 rounded-md border border-[#f3c2c9] bg-[#fce9ea] px-2.5 text-xs font-semibold text-[#a32840]"
                            disabled={promiseBusyId === p.id}
                            onClick={() => void handlePromiseStatus(p.id, 'missed')}
                          >
                            Missed
                          </button>
                          <button
                            className="min-h-9 rounded-md border border-[#dce3eb] px-2.5 text-xs font-semibold text-[#546277]"
                            disabled={promiseBusyId === p.id}
                            onClick={() => void handlePromiseStatus(p.id, 'cancelled')}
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

            <CasePromiseFormPanel caseId={caseRecord.id} onSuccess={handleMutationSuccess} />
          </div>

          <section className={`${panel} p-5`}>
            <Heading
              title="Relevant Case Payments"
              description="Only gateway-verified confirmed payments count toward recovery."
            />
            {payments.length === 0 ? (
              <p className={`mt-4 ${muted}`}>No payment records linked to this case.</p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full whitespace-nowrap text-left">
                  <thead className="border-y border-[#e3e8ef] bg-[#f8fafc] text-[#546277]">
                    <tr>
                      {['Reference', 'Amount', 'Method', 'Verification', 'Status', 'Date'].map((h) => (
                        <th key={h} className="px-3 py-2 font-semibold first:pl-0">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {payments.map((pay) => (
                      <tr key={pay.id} className="border-b border-[#edf0f4] last:border-b-0">
                        <td className="px-3 py-2 pl-0 font-medium">{pay.transaction_reference}</td>
                        <td className="px-3 py-2 font-semibold">{money(Number(pay.amount || 0))}</td>
                        <td className="px-3 py-2 uppercase">{pay.payment_method}</td>
                        <td className="px-3 py-2">
                          {pay.verified_by_gateway ? 'Verified by Gateway' : 'Awaiting Verification'}
                        </td>
                        <td className="px-3 py-2">
                          <Badge tone={pay.verified_by_gateway ? 0 : 2}>
                            {formatCaseLabel(pay.payment_status)}
                          </Badge>
                        </td>
                        <td className={`px-3 py-2 ${muted}`}>{formatDateTime(pay.paid_at || pay.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {tab === 'grievances_alerts' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className={`${panel} space-y-3 p-5`}>
            <Heading
              title={`Borrower Grievances (${grievances.length})`}
              description="Submitted by borrower or team on this assigned case."
            />
            {grievances.length === 0 ? (
              <p className={muted}>No grievances filed on this case.</p>
            ) : (
              grievances.map((g) => (
                <div key={g.id} className="rounded-lg border border-[#edf0f4] p-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#172033]">{formatCaseLabel(g.category)}</span>
                    <Badge tone={['resolved', 'rejected'].includes(g.status) ? 0 : 3}>
                      {formatCaseLabel(g.status)}
                    </Badge>
                  </div>
                  <p className="mt-1 text-[#344054]">{g.description}</p>
                  {g.resolution_notes && (
                    <p className="mt-1 text-xs text-[#08685e]">Resolution: {g.resolution_notes}</p>
                  )}
                  <p className={`mt-1 text-xs ${muted}`}>{formatDateTime(g.created_at)}</p>
                </div>
              ))
            )}
          </section>

          <section className={`${panel} space-y-3 p-5`}>
            <Heading
              title={`Agent Compliance Alerts (${complianceAlerts.length})`}
              description="Compliance safeguards attached to your assigned outreach."
            />
            {complianceAlerts.length === 0 ? (
              <p className={muted}>No compliance alerts on this case.</p>
            ) : (
              complianceAlerts.map((a) => (
                <div key={a.id} className="rounded-lg border border-[#edf0f4] p-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#172033]">{a.alert_type}</span>
                    <Badge tone={['resolved', 'dismissed'].includes(a.status) ? 0 : 2}>
                      {formatCaseLabel(a.status)}
                    </Badge>
                  </div>
                  <p className="mt-1 text-[#344054]">{a.description}</p>
                  <p className={`mt-1 text-xs ${muted}`}>{formatDateTime(a.created_at)}</p>
                </div>
              ))
            )}
          </section>
        </div>
      )}

      {tab === 'voice' && (
        <section className={`${panel} space-y-3 p-5`}>
          <Heading
            title={`Case Voice Notes (${voiceNotes.length})`}
            description={`Borrower preferred language: ${borrower.preferred_language}`}
          >
            <button className={button} onClick={() => navigate('/agent/voice')}>
              Open Voice Studio
            </button>
          </Heading>
          {voiceNotes.length === 0 ? (
            <p className={muted}>No voice notes uploaded for this case yet.</p>
          ) : (
            voiceNotes.map((v) => (
              <div key={v.id} className="rounded-lg border border-[#edf0f4] p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge tone={v.analysis_status === 'completed' ? 0 : 2}>
                    {formatCaseLabel(v.analysis_status)}
                  </Badge>
                  <span className={`text-xs ${muted}`}>{formatDateTime(v.created_at)}</span>
                </div>
                <p className="mt-2 text-[#172033]">
                  {v.transcription || 'Audio stored as pending; AI transcription is not configured.'}
                </p>
              </div>
            ))
          )}
        </section>
      )}
    </div>
  )
}

