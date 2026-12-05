import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Handshake,
  IndianRupee,
  RefreshCw,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Badge } from '@/components/common/Badge'
import { Heading } from '@/components/common/Heading'
import { api } from '@/services/api'
import type { AgentAvailabilityStatus, AgentDashboardData } from '@/types/api'
import { formatCaseLabel } from '@/utils/caseFormat'
import { formatCompactINR, money } from '@/utils/format'
import { button, field, muted, panel, primary } from '@/utils/styles'

const AVAILABILITY_OPTIONS: AgentAvailabilityStatus[] = ['available', 'busy', 'offline', 'on_leave']

export function AgentOverview() {
  const navigate = useNavigate()
  const [data, setData] = useState<AgentDashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [updatingStatus, setUpdatingStatus] = useState(false)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)

  const loadDashboard = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await api.agents.myDashboard()
      setData(res.data)
    } catch (err) {
      setData(null)
      setError(err instanceof Error ? err.message : 'Failed to load agent dashboard')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadDashboard()
  }, [loadDashboard])

  const handleAvailabilityChange = async (nextStatus: AgentAvailabilityStatus) => {
    if (!data || updatingStatus || nextStatus === data.kpis.availabilityStatus) return
    setUpdatingStatus(true)
    setStatusMessage(null)
    try {
      const res = await api.agents.updateAvailability(nextStatus)
      setData((prev) =>
        prev
          ? {
              ...prev,
              agent: res.data,
              kpis: { ...prev.kpis, availabilityStatus: res.data.availability_status },
            }
          : prev,
      )
      setStatusMessage(`Availability updated to ${formatCaseLabel(nextStatus)}.`)
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Failed to update availability')
    } finally {
      setUpdatingStatus(false)
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className={`${panel} h-28 animate-pulse p-4`} />
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className={`${panel} h-64 animate-pulse p-5`} />
          <div className={`${panel} h-64 animate-pulse p-5`} />
        </div>
      </div>
    )
  }

  if (error || !data) {
    return (
      <section className={`${panel} space-y-4 p-5`}>
        <div role="alert" className="flex items-center gap-2 text-[#a32840]">
          <AlertCircle size={18} />
          <span className="font-semibold">{error || 'Unable to load agent dashboard'}</span>
        </div>
        <button className={button} onClick={() => void loadDashboard()}>
          <RefreshCw size={15} /> Retry
        </button>
      </section>
    )
  }

  const { kpis, charts, agent } = data
  const workloadPct = Math.min(
    100,
    Math.round((Number(kpis.currentWorkload || 0) / Math.max(1, kpis.maxActiveCases)) * 100),
  )

  return (
    <div className="space-y-5">
      <section className={`${panel} p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-[#172033]">
                {agent.profiles?.full_name || agent.employee_code}
              </h2>
              <Badge tone={kpis.availabilityStatus === 'available' ? 0 : kpis.availabilityStatus === 'busy' ? 2 : 1}>
                {formatCaseLabel(kpis.availabilityStatus)}
              </Badge>
              <span className={`text-xs ${muted}`}>
                Code: {agent.employee_code} · Workload {kpis.currentWorkload}/{kpis.maxActiveCases} ({workloadPct}%)
              </span>
            </div>
            {statusMessage && (
              <p className="mt-1 text-xs font-semibold text-[#08685e]">{statusMessage}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 text-xs font-semibold text-[#344054]">
              <span>Availability</span>
              <select
                aria-label="Availability status"
                className={field}
                value={kpis.availabilityStatus}
                disabled={updatingStatus}
                onChange={(e) => void handleAvailabilityChange(e.target.value as AgentAvailabilityStatus)}
              >
                {AVAILABILITY_OPTIONS.map((st) => (
                  <option key={st} value={st}>
                    {formatCaseLabel(st)}
                  </option>
                ))}
              </select>
            </label>
            <button className={primary} onClick={() => navigate('/agent/cases')}>
              Open My Cases <ArrowRight size={15} />
            </button>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <section className={`${panel} p-4`}>
          <div className="flex items-center justify-between">
            <p className={`text-xs font-medium ${muted}`}>Assigned Active Cases</p>
            <ClipboardCheck size={16} className="text-[#08776b]" />
          </div>
          <p className="mt-1.5 text-2xl font-bold text-[#172033]">{kpis.assignedActiveCases}</p>
          <p className={`mt-1 text-xs ${muted}`}>
            {kpis.totalAssignedCases} total · {kpis.casesResolvedCount} resolved/closed
          </p>
        </section>

        <section className={`${panel} p-4`}>
          <div className="flex items-center justify-between">
            <p className={`text-xs font-medium ${muted}`}>Today & Overdue Follow-ups</p>
            <CalendarClock size={16} className={kpis.overdueFollowupsCount > 0 ? 'text-[#a32840]' : 'text-[#08776b]'} />
          </div>
          <p className="mt-1.5 text-2xl font-bold text-[#172033]">
            {kpis.todayFollowupsCount} today
          </p>
          <p className={`mt-1 text-xs ${kpis.overdueFollowupsCount > 0 ? 'font-semibold text-[#a32840]' : muted}`}>
            {kpis.overdueFollowupsCount} overdue follow-up(s)
          </p>
        </section>

        <section className={`${panel} p-4`}>
          <div className="flex items-center justify-between">
            <p className={`text-xs font-medium ${muted}`}>Confirmed Collection</p>
            <IndianRupee size={16} className="text-[#08776b]" />
          </div>
          <p className="mt-1.5 text-2xl font-bold text-[#172033]">
            {formatCompactINR(kpis.confirmedCollected)}
          </p>
          <p className={`mt-1 text-xs ${muted}`}>
            {kpis.pendingPaymentsCount > 0
              ? `${money(kpis.pendingVerificationAmount)} awaiting verification`
              : 'No pending gateway payments'}
          </p>
        </section>

        <section className={`${panel} p-4`}>
          <div className="flex items-center justify-between">
            <p className={`text-xs font-medium ${muted}`}>Active Promises to Pay</p>
            <Handshake size={16} className="text-[#08776b]" />
          </div>
          <p className="mt-1.5 text-2xl font-bold text-[#172033]">{kpis.activePromisesCount}</p>
          <p className={`mt-1 text-xs ${muted}`}>
            {money(kpis.activePromisesAmount)} committed · {kpis.promiseFulfilmentRate}% fulfilled
          </p>
        </section>

        <section className={`${panel} p-4`}>
          <div className="flex items-center justify-between">
            <p className={`text-xs font-medium ${muted}`}>Assigned Outstanding</p>
            <CheckCircle2 size={16} className="text-[#08776b]" />
          </div>
          <p className="mt-1.5 text-2xl font-bold text-[#172033]">
            {formatCompactINR(kpis.totalAssignedOutstanding)}
          </p>
          <p className={`mt-1 text-xs ${muted}`}>
            {charts.interactionsLast14d} interaction(s) logged in 14 days
          </p>
        </section>

        <section className={`${panel} p-4`}>
          <div className="flex items-center justify-between">
            <p className={`text-xs font-medium ${muted}`}>Workload Capacity</p>
            <AlertCircle size={16} className={kpis.openComplianceAlertsCount > 0 ? 'text-[#a32840]' : 'text-[#08776b]'} />
          </div>
          <p className="mt-1.5 text-2xl font-bold text-[#172033]">
            {kpis.currentWorkload} / {kpis.maxActiveCases}
          </p>
          <p className={`mt-1 text-xs ${muted}`}>
            {kpis.openComplianceAlertsCount} open compliance alert(s)
          </p>
        </section>
      </div>

      {kpis.totalAssignedCases === 0 && (
        <section className={`${panel} p-5`}>
          <Heading
            title="No Cases Currently Assigned"
            description="Your queue has 0 assigned recovery cases right now. Once a manager assigns cases to you, KPIs, charts, and follow-up reminders will populate automatically."
          >
            <button className={button} onClick={() => navigate('/agent/profile')}>
              Check Alerts & Profile
            </button>
          </Heading>
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <section className={`${panel} p-5`}>
          <Heading
            title="Collection Performance Over Time"
            description="Gateway-confirmed recovery vs unverified initiated payments on your cases."
          />
          {charts.collectionPerformanceOverTime.length === 0 ? (
            <p className={`mt-6 text-sm ${muted}`}>
              No payment activity recorded on your assigned cases yet.
            </p>
          ) : (
            <div className="mt-4 h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.collectionPerformanceOverTime}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#edf0f4" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#546277' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#546277' }} />
                  <Tooltip formatter={(val: unknown) => money(Number(val || 0))} />
                  <Bar dataKey="confirmed" name="Confirmed Paid" fill="#0d9488" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="unverified" name="Awaiting Verification" fill="#eab65c" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className={`${panel} p-5`}>
          <Heading
            title="Case Status Distribution"
            description="Breakdown of your assigned portfolio by workflow stage."
          />
          {charts.statusDistribution.length === 0 ? (
            <p className={`mt-6 text-sm ${muted}`}>
              No assigned cases available to plot status distribution.
            </p>
          ) : (
            <div className="mt-4 h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={charts.statusDistribution.map((s) => ({
                    ...s,
                    label: formatCaseLabel(s.status),
                  }))}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#edf0f4" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#546277' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#546277' }} />
                  <Tooltip />
                  <Bar dataKey="count" name="Cases" fill="#36568d" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className={`${panel} p-5`}>
          <Heading
            title="Follow-up Schedule Health"
            description="Active case follow-ups by urgency window."
          />
          <div className="mt-4 h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.followupCompletion}>
                <CartesianGrid strokeDasharray="3 3" stroke="#edf0f4" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#546277' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#546277' }} />
                <Tooltip />
                <Bar dataKey="count" name="Active Cases" fill="#08776b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className={`${panel} p-5`}>
          <Heading
            title="Personal Recovery Summary"
            description="Real recovery metrics scoped strictly to your assigned cases."
          />
          <dl className="mt-4 grid grid-cols-2 gap-4">
            {[
              ['Total Assigned Portfolio', money(kpis.totalAssignedOutstanding)],
              ['Confirmed Collected', money(kpis.confirmedCollected)],
              ['Unverified Initiated', money(kpis.pendingVerificationAmount)],
              ['Promise Fulfilment Rate', `${kpis.promiseFulfilmentRate}%`],
              ['Interactions (14d)', String(charts.interactionsLast14d)],
              ['Open Compliance Alerts', String(kpis.openComplianceAlertsCount)],
            ].map(([label, val]) => (
              <div key={label}>
                <dt className={`text-xs ${muted}`}>{label}</dt>
                <dd className="mt-0.5 text-base font-bold text-[#172033]">{val}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  )
}

