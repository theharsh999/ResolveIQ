import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertCircle, Bell, LogOut, RefreshCw, ShieldCheck, UserCircle2 } from 'lucide-react'
import { Badge } from '@/components/common/Badge'
import { Heading } from '@/components/common/Heading'
import { useAuth } from '@/hooks/useAuth'
import { api } from '@/services/api'
import type {
  AgentAvailabilityStatus,
  AgentNotificationsData,
  AgentSummaryRecord,
} from '@/types/api'
import { formatCaseLabel, formatDateTime } from '@/utils/caseFormat'
import { button, field, muted, panel } from '@/utils/styles'

const AVAILABILITY_OPTIONS: AgentAvailabilityStatus[] = ['available', 'busy', 'offline', 'on_leave']

export function AgentProfile() {
  const navigate = useNavigate()
  const { user, logout } = useAuth()

  const [agent, setAgent] = useState<AgentSummaryRecord | null>(null)
  const [notifications, setNotifications] = useState<AgentNotificationsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [savingAvail, setSavingAvail] = useState(false)
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null)

  const loadData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [agentsRes, notifRes] = await Promise.all([
        api.agents.list(),
        api.agents.myNotifications(),
      ])
      setAgent((agentsRes.data || [])[0] || null)
      setNotifications(notifRes.data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load profile and alerts')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const handleAvailabilityChange = async (next: AgentAvailabilityStatus) => {
    if (!agent || savingAvail || next === agent.availability_status) return
    setSavingAvail(true)
    setStatusFeedback(null)
    try {
      const res = await api.agents.updateAvailability(next)
      setAgent(res.data)
      setStatusFeedback(`Availability updated to ${formatCaseLabel(next)}.`)
    } catch (err) {
      setStatusFeedback(err instanceof Error ? err.message : 'Unable to update availability')
    } finally {
      setSavingAvail(false)
    }
  }

  if (loading) {
    return (
      <div className="grid gap-4 lg:grid-cols-2">
        <div className={`${panel} h-56 animate-pulse p-5`} />
        <div className={`${panel} h-56 animate-pulse p-5`} />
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
        <Heading title="Agent Profile & Availability" />
        <div className="mt-4 flex items-center gap-3">
          <span className="grid size-12 place-items-center rounded-full bg-[#e4f4ef] text-[#08776b]">
            <UserCircle2 size={24} />
          </span>
          <div>
            <p className="text-base font-bold text-[#172033]">
              {agent?.profiles?.full_name || user?.profile.full_name}
            </p>
            <p className={`text-xs ${muted}`}>
              {agent?.profiles?.email || user?.profile.email} · Code: {agent?.employee_code || '—'}
            </p>
          </div>
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-4 border-t border-[#edf0f4] pt-4">
          {[
            ['Region', agent?.region_city ? `${agent.region_city}, ${agent.region_state || ''}` : 'Not specified'],
            ['Active Workload', `${agent?.current_workload ?? 0} / ${agent?.max_active_cases ?? 25}`],
            ['Account Status', formatCaseLabel(agent?.profiles?.account_status || user?.profile.account_status)],
            ['Role', formatCaseLabel(user?.role)],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className={`text-xs ${muted}`}>{k}</dt>
              <dd className="mt-0.5 font-semibold text-[#172033]">{v}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-4 space-y-2 border-t border-[#edf0f4] pt-4">
          <label className="grid gap-1 font-semibold text-[#344054]">
            Update Availability Status
            <select
              name="availability_status"
              className={field}
              value={agent?.availability_status || 'available'}
              disabled={savingAvail || !agent}
              onChange={(e) => void handleAvailabilityChange(e.target.value as AgentAvailabilityStatus)}
            >
              {AVAILABILITY_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {formatCaseLabel(st)}
                </option>
              ))}
            </select>
          </label>
          {statusFeedback && (
            <p className="text-xs font-semibold text-[#08685e]">{statusFeedback}</p>
          )}
          <div className="flex items-start gap-2 rounded-lg bg-[#f8fafc] p-3 text-xs text-[#546277]">
            <ShieldCheck size={15} className="mt-0.5 shrink-0 text-[#08776b]" />
            <span>
              Case assignment is manager-controlled; agents can update availability status only and cannot assign or reassign cases.
            </span>
          </div>
        </div>

        <div className="mt-4 flex justify-end border-t border-[#edf0f4] pt-4">
          <button
            className={button}
            onClick={async () => {
              await logout()
              navigate('/login', { replace: true })
            }}
          >
            <LogOut size={15} /> Sign out
          </button>
        </div>
      </section>

      <section className={`${panel} p-5`}>
        <Heading
          title="Assignments & Follow-up Alerts"
          description="Live assignment notifications and follow-ups due within 24 hours or overdue."
        >
          <button className={button} onClick={() => void loadData()}>
            <RefreshCw size={14} /> Refresh
          </button>
        </Heading>

        <div className="mt-4 space-y-3">
          {(notifications?.alerts || []).length === 0 && (notifications?.dbNotifications || []).length === 0 ? (
            <p className={muted}>No active assignment or follow-up alerts right now.</p>
          ) : (
            <>
              {(notifications?.alerts || []).map((alert) => (
                <div
                  key={alert.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#edf0f4] p-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <Bell size={14} className={alert.type === 'overdue_followup' ? 'text-[#a32840]' : 'text-[#08776b]'} />
                      <span className="font-semibold text-[#172033]">{alert.title}</span>
                      <Badge tone={alert.type === 'overdue_followup' ? 3 : alert.type === 'upcoming_followup' ? 2 : 0}>
                        {formatCaseLabel(alert.type)}
                      </Badge>
                    </div>
                    <p className={`mt-1 text-xs ${muted}`}>{alert.detail}</p>
                  </div>
                  <button
                    className="text-xs font-semibold text-[#08776b] hover:underline"
                    onClick={() => navigate(`/agent/cases/${alert.caseId}`)}
                  >
                    Open Case
                  </button>
                </div>
              ))}

              {(notifications?.dbNotifications || []).map((n) => (
                <div key={n.id} className="rounded-lg border border-[#edf0f4] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#172033]">{formatCaseLabel(n.notification_type)}</span>
                    <Badge tone={n.delivery_status === 'failed' ? 3 : 1}>{formatCaseLabel(n.delivery_status)}</Badge>
                  </div>
                  <p className="mt-1 text-sm text-[#344054]">{n.message_body}</p>
                  <p className={`mt-1 text-xs ${muted}`}>{formatDateTime(n.sent_at || n.created_at)}</p>
                </div>
              ))}
            </>
          )}

          {notifications && !notifications.supportsReadTracking && (
            <p className={`border-t border-[#edf0f4] pt-3 text-xs ${muted}`}>
              Note: Backend `notifications` stores delivery status (`queued`/`sent`/`delivered`); read/unread acknowledgement state is not persisted in the current database schema.
            </p>
          )}
        </div>
      </section>
    </div>
  )
}

