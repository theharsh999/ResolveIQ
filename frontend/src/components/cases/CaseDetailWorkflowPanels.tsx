import { useEffect, useState, type FormEvent } from 'react'
import { AlertCircle } from 'lucide-react'
import { Heading } from '@/components/common/Heading'
import { api } from '@/services/api'
import type {
  AgentSummaryRecord,
  CaseAssignmentItem,
  CaseChannel,
  CasePriority,
  CaseStatus,
  RecoveryCaseRecord,
} from '@/types/api'
import {
  CASE_CHANNEL_OPTIONS,
  CASE_PRIORITY_OPTIONS,
  formatCaseLabel,
  toDatetimeLocalValue,
} from '@/utils/caseFormat'
import { button, field, muted, panel, primary } from '@/utils/styles'

const INTERACTION_TYPES = [
  'call',
  'visit',
  'whatsapp',
  'sms',
  'email',
  'callback_scheduled',
  'note',
  'status_change',
] as const

const INTERACTION_CHANNELS = ['phone', 'field', 'whatsapp', 'sms', 'email', 'portal', 'system'] as const

function InlineFormError({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-lg border border-[#f3c2c9] bg-[#fce9ea] p-3 text-sm text-[#a32840]"
    >
      <AlertCircle size={16} className="mt-0.5 shrink-0" />
      <span>{message}</span>
    </div>
  )
}

export function CaseWorkflowUpdatePanel({
  caseRecord,
  allowedStatusTransitions,
  canEditManagerFields,
  onSuccess,
}: {
  caseRecord: RecoveryCaseRecord
  allowedStatusTransitions: CaseStatus[]
  canEditManagerFields: boolean
  onSuccess: (message: string) => void
}) {
  const [caseStatus, setCaseStatus] = useState<CaseStatus>(caseRecord.case_status)
  const [priority, setPriority] = useState<CasePriority>(caseRecord.priority)
  const [channel, setChannel] = useState<CaseChannel>(caseRecord.recovery_channel)
  const [nextFollowup, setNextFollowup] = useState(toDatetimeLocalValue(caseRecord.next_followup_at))
  const [notes, setNotes] = useState(caseRecord.notes || '')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setCaseStatus(caseRecord.case_status)
    setPriority(caseRecord.priority)
    setChannel(caseRecord.recovery_channel)
    setNextFollowup(toDatetimeLocalValue(caseRecord.next_followup_at))
    setNotes(caseRecord.notes || '')
    setError(null)
  }, [caseRecord])

  const statusOptions: CaseStatus[] = [
    caseRecord.case_status,
    ...allowedStatusTransitions.filter((s) => s !== caseRecord.case_status),
  ]

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (submitting) return

    setError(null)
    setSubmitting(true)
    try {
      const payload: {
        case_status?: CaseStatus
        priority?: CasePriority
        recovery_channel?: CaseChannel
        next_followup_at?: string | null
        notes?: string | null
      } = {
        case_status: caseStatus,
        next_followup_at: nextFollowup ? new Date(nextFollowup).toISOString() : null,
        notes: notes.trim() || null,
      }
      if (canEditManagerFields) {
        payload.priority = priority
        payload.recovery_channel = channel
      }

      await api.cases.update(caseRecord.id, payload)
      onSuccess(`Case ${caseRecord.case_reference} workflow updated.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update recovery case')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className={`${panel} p-5`}>
      <Heading
        title="Workflow & Follow-up"
        description="Update permitted status transitions, priority, channel, and follow-up timing."
      />
      <form className="mt-4 space-y-3" onSubmit={handleSubmit}>
        <InlineFormError message={error} />
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 font-semibold text-[#344054]">
            Case Status
            <select
              name="case_status"
              className={field}
              value={caseStatus}
              disabled={submitting || statusOptions.length <= 1}
              onChange={(e) => setCaseStatus(e.target.value as CaseStatus)}
            >
              {statusOptions.map((st) => (
                <option key={st} value={st}>
                  {formatCaseLabel(st)}
                </option>
              ))}
            </select>
          </label>

          <label className="grid gap-1 font-semibold text-[#344054]">
            Next Follow-up
            <input
              name="next_followup_at"
              type="datetime-local"
              className={field}
              value={nextFollowup}
              disabled={submitting}
              onChange={(e) => setNextFollowup(e.target.value)}
            />
          </label>
        </div>

        {canEditManagerFields && (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 font-semibold text-[#344054]">
              Priority
              <select
                name="priority"
                className={field}
                value={priority}
                disabled={submitting}
                onChange={(e) => setPriority(e.target.value as CasePriority)}
              >
                {CASE_PRIORITY_OPTIONS.map((p) => (
                  <option key={p} value={p}>
                    {formatCaseLabel(p)}
                  </option>
                ))}
              </select>
            </label>

            <label className="grid gap-1 font-semibold text-[#344054]">
              Recovery Channel
              <select
                name="recovery_channel"
                className={field}
                value={channel}
                disabled={submitting}
                onChange={(e) => setChannel(e.target.value as CaseChannel)}
              >
                {CASE_CHANNEL_OPTIONS.map((ch) => (
                  <option key={ch} value={ch}>
                    {formatCaseLabel(ch)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}

        <label className="grid gap-1 font-semibold text-[#344054]">
          Case Notes
          <textarea
            name="notes"
            rows={3}
            className={`${field} h-auto py-2`}
            value={notes}
            disabled={submitting}
            placeholder="Operational recovery notes..."
            onChange={(e) => setNotes(e.target.value)}
          />
        </label>

        <p className={`text-xs ${muted}`}>
          Balances, overdue days, risk score, borrower link, and direct agent IDs remain protected by backend policy.
        </p>

        <div className="flex justify-end">
          <button type="submit" className={primary} disabled={submitting}>
            {submitting ? 'Saving...' : 'Save Workflow Changes'}
          </button>
        </div>
      </form>
    </section>
  )
}

export function CaseAssignmentPanel({
  caseRecord,
  agents,
  activeAssignment,
  onSuccess,
}: {
  caseRecord: RecoveryCaseRecord
  agents: AgentSummaryRecord[]
  activeAssignment: CaseAssignmentItem | undefined
  onSuccess: (message: string) => void
}) {
  const [selectedAgentId, setSelectedAgentId] = useState(caseRecord.assigned_agent_id || '')
  const [reason, setReason] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setSelectedAgentId(caseRecord.assigned_agent_id || '')
    setReason('')
    setError(null)
  }, [caseRecord.assigned_agent_id, caseRecord.id])

  const isClosedCase = ['resolved', 'closed'].includes(caseRecord.case_status)

  const handleAssign = async (e: FormEvent) => {
    e.preventDefault()
    if (submitting || isClosedCase) return
    if (!selectedAgentId) {
      setError('Select an agent to assign this case.')
      return
    }
    if (selectedAgentId === caseRecord.assigned_agent_id) {
      setError('Case is already assigned to the selected agent.')
      return
    }

    setError(null)
    setSubmitting(true)
    try {
      await api.assignments.create({
        case_id: caseRecord.id,
        agent_id: selectedAgentId,
        reason: reason.trim() || undefined,
      })
      onSuccess(caseRecord.assigned_agent_id ? 'Case reassigned cleanly.' : 'Agent assigned to case.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to assign agent')
    } finally {
      setSubmitting(false)
    }
  }

  const handleUnassign = async () => {
    if (!activeAssignment || submitting) return
    setError(null)
    setSubmitting(true)
    try {
      await api.assignments.update(activeAssignment.id, {
        assignment_status: 'unassigned',
        reason: reason.trim() || 'Unassigned from case workspace',
      })
      onSuccess('Case unassigned from active agent.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to unassign agent')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className={`${panel} p-5`}>
      <Heading
        title="Agent Assignment"
        description="Assign or reassign ownership through the authorized assignment workflow."
      />
      <form className="mt-4 space-y-3" onSubmit={handleAssign}>
        <InlineFormError message={error} />
        <label className="grid gap-1 font-semibold text-[#344054]">
          Assigned Agent
          <select
            name="agent_id"
            className={field}
            value={selectedAgentId}
            disabled={submitting || isClosedCase}
            onChange={(e) => setSelectedAgentId(e.target.value)}
          >
            <option value="">Select agent...</option>
            {agents.map((ag) => (
              <option key={ag.id} value={ag.id}>
                {ag.profiles?.full_name || ag.employee_code} ({ag.employee_code} ·{' '}
                {ag.availability_status} · {ag.current_workload ?? 0}/{ag.max_active_cases ?? 25})
              </option>
            ))}
          </select>
        </label>

        <label className="grid gap-1 font-semibold text-[#344054]">
          Assignment Reason
          <input
            name="reason"
            className={field}
            value={reason}
            disabled={submitting || isClosedCase}
            placeholder="Optional assignment or handover note"
            onChange={(e) => setReason(e.target.value)}
          />
        </label>

        {isClosedCase && (
          <p className={`text-xs ${muted}`}>
            Resolved or closed cases cannot be assigned or reassigned.
          </p>
        )}

        <div className="flex flex-wrap justify-end gap-2">
          {activeAssignment && !isClosedCase && (
            <button
              type="button"
              className={button}
              disabled={submitting}
              onClick={() => void handleUnassign()}
            >
              Unassign
            </button>
          )}
          <button type="submit" className={primary} disabled={submitting || isClosedCase}>
            {submitting
              ? 'Updating...'
              : caseRecord.assigned_agent_id
                ? 'Reassign Agent'
                : 'Assign Agent'}
          </button>
        </div>
      </form>
    </section>
  )
}

export function CaseInteractionFormPanel({
  caseId,
  onSuccess,
}: {
  caseId: string
  onSuccess: (message: string) => void
}) {
  const [interactionType, setInteractionType] = useState<(typeof INTERACTION_TYPES)[number]>('call')
  const [channel, setChannel] = useState<(typeof INTERACTION_CHANNELS)[number]>('phone')
  const [outcome, setOutcome] = useState('')
  const [notes, setNotes] = useState('')
  const [nextFollowup, setNextFollowup] = useState('')
  const [gpsLat, setGpsLat] = useState('')
  const [gpsLng, setGpsLng] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleCaptureGps = () => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported in this browser; enter coordinates manually or leave blank.')
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsLat(pos.coords.latitude.toFixed(6))
        setGpsLng(pos.coords.longitude.toFixed(6))
        setError(null)
      },
      () => {
        setError('Unable to read device GPS coordinates; leave blank or enter manually.')
      },
      { enableHighAccuracy: true, timeout: 6000 },
    )
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (submitting) return
    setError(null)
    setSubmitting(true)
    try {
      await api.cases.addInteraction(caseId, {
        interaction_type: interactionType,
        channel,
        outcome: outcome.trim() || undefined,
        notes: notes.trim() || undefined,
        next_followup_at: nextFollowup ? new Date(nextFollowup).toISOString() : undefined,
        gps_latitude: gpsLat.trim() ? Number(gpsLat) : undefined,
        gps_longitude: gpsLng.trim() ? Number(gpsLng) : undefined,
      })
      setOutcome('')
      setNotes('')
      setNextFollowup('')
      setGpsLat('')
      setGpsLng('')
      onSuccess('Case interaction recorded.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to record interaction')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className={`${panel} p-5`}>
      <Heading
        title="Record Case Interaction"
        description="Log borrower outreach, outcomes, and optional next follow-up date."
      />
      <form className="mt-4 space-y-3" onSubmit={handleSubmit}>
        <InlineFormError message={error} />
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 font-semibold text-[#344054]">
            Interaction Type
            <select
              name="interaction_type"
              className={field}
              value={interactionType}
              disabled={submitting}
              onChange={(e) => setInteractionType(e.target.value as (typeof INTERACTION_TYPES)[number])}
            >
              {INTERACTION_TYPES.map((t) => (
                <option key={t} value={t}>
                  {formatCaseLabel(t)}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 font-semibold text-[#344054]">
            Channel
            <select
              name="channel"
              className={field}
              value={channel}
              disabled={submitting}
              onChange={(e) => setChannel(e.target.value as (typeof INTERACTION_CHANNELS)[number])}
            >
              {INTERACTION_CHANNELS.map((c) => (
                <option key={c} value={c}>
                  {formatCaseLabel(c)}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 font-semibold text-[#344054]">
            Outcome
            <input
              name="outcome"
              className={field}
              value={outcome}
              disabled={submitting}
              placeholder="e.g. callback_requested"
              onChange={(e) => setOutcome(e.target.value)}
            />
          </label>
          <label className="grid gap-1 font-semibold text-[#344054]">
            Update Next Follow-up (Optional)
            <input
              name="next_followup_at"
              type="datetime-local"
              className={field}
              value={nextFollowup}
              disabled={submitting}
              onChange={(e) => setNextFollowup(e.target.value)}
            />
          </label>
        </div>

        <label className="grid gap-1 font-semibold text-[#344054]">
          Notes
          <textarea
            name="notes"
            rows={2}
            className={`${field} h-auto py-2`}
            value={notes}
            disabled={submitting}
            placeholder="Summarize conversation details or borrower request..."
            onChange={(e) => setNotes(e.target.value)}
          />
        </label>

        {interactionType === 'visit' && (
          <div className="space-y-2 rounded-lg border border-[#e3e8ef] bg-[#f8fafc] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#344054]">
                Field Visit GPS Check-in (Optional)
              </span>
              <button
                type="button"
                className={button}
                disabled={submitting}
                onClick={handleCaptureGps}
              >
                Use Current GPS
              </button>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <input
                name="gps_latitude"
                aria-label="GPS Latitude"
                className={field}
                value={gpsLat}
                disabled={submitting}
                placeholder="Latitude (e.g. 19.076000)"
                onChange={(e) => setGpsLat(e.target.value)}
              />
              <input
                name="gps_longitude"
                aria-label="GPS Longitude"
                className={field}
                value={gpsLng}
                disabled={submitting}
                placeholder="Longitude (e.g. 72.877700)"
                onChange={(e) => setGpsLng(e.target.value)}
              />
            </div>
          </div>
        )}

        <div className="flex justify-end">
          <button type="submit" className={primary} disabled={submitting}>
            {submitting ? 'Recording...' : 'Record Interaction'}
          </button>
        </div>
      </form>
    </section>
  )
}

export function CasePromiseFormPanel({
  caseId,
  onSuccess,
}: {
  caseId: string
  onSuccess: (message: string) => void
}) {
  const [amount, setAmount] = useState('')
  const [promisedDate, setPromisedDate] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (submitting) return
    const num = Number(amount)
    if (!Number.isFinite(num) || num <= 0) {
      setError('Promised amount must be greater than zero.')
      return
    }
    if (!promisedDate) {
      setError('Promised payment date is required.')
      return
    }

    setError(null)
    setSubmitting(true)
    try {
      await api.cases.addPromise(caseId, {
        promised_amount: num,
        promised_date: promisedDate,
      })
      setAmount('')
      setPromisedDate('')
      onSuccess('Promise-to-pay recorded.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to record promise-to-pay')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className={`${panel} p-5`}>
      <Heading
        title="Add Promise to Pay"
        description="Record a new borrower repayment commitment on this case."
      />
      <form className="mt-4 space-y-3" onSubmit={handleSubmit}>
        <InlineFormError message={error} />
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 font-semibold text-[#344054]">
            Promised Amount (₹) *
            <input
              name="promised_amount"
              type="number"
              min="1"
              step="0.01"
              className={field}
              value={amount}
              disabled={submitting}
              placeholder="e.g. 15000"
              onChange={(e) => setAmount(e.target.value)}
              required
            />
          </label>
          <label className="grid gap-1 font-semibold text-[#344054]">
            Promised Date *
            <input
              name="promised_date"
              type="date"
              className={field}
              value={promisedDate}
              disabled={submitting}
              onChange={(e) => setPromisedDate(e.target.value)}
              required
            />
          </label>
        </div>
        <div className="flex justify-end">
          <button type="submit" className={primary} disabled={submitting}>
            {submitting ? 'Saving...' : 'Record Promise'}
          </button>
        </div>
      </form>
    </section>
  )
}

