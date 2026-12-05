import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  AlertCircle,
  KeyRound,
  Pencil,
  RefreshCw,
} from 'lucide-react'
import { BorrowerFormModal } from '@/components/borrowers/BorrowerFormModal'
import { Badge } from '@/components/common/Badge'
import { Heading } from '@/components/common/Heading'
import { useRecoveryDemo } from '@/hooks/useRecoveryDemo'
import { api } from '@/services/api'
import type { BorrowerDetailsData } from '@/types/api'
import { formatRelativeTimestamp, money } from '@/utils/format'
import { button, muted, panel, primary } from '@/utils/styles'

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

export function BorrowerDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { setNotice } = useRecoveryDemo()

  const [details, setDetails] = useState<BorrowerDetailsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [editOpen, setEditOpen] = useState(false)

  const [inviteLoading, setInviteLoading] = useState(false)
  const [inviteInfo, setInviteInfo] = useState<{ code: string; expiresAt: string } | null>(null)
  const [inviteError, setInviteError] = useState<string | null>(null)
  const reqIdRef = useRef(0)

  const loadDetails = useCallback(async () => {
    if (!id) return
    const reqId = ++reqIdRef.current
    setLoading(true)
    setError(null)
    try {
      const res = await api.borrowers.getDetails(id)
      if (reqId !== reqIdRef.current) return
      setDetails(res.data)
    } catch (err) {
      if (reqId !== reqIdRef.current) return
      setDetails(null)
      setError(err instanceof Error ? err.message : 'Failed to load borrower details')
    } finally {
      if (reqId === reqIdRef.current) setLoading(false)
    }
  }, [id])

  useEffect(() => {
    setInviteInfo(null)
    setInviteError(null)
    void loadDetails()
    return () => {
      reqIdRef.current += 1
    }
  }, [loadDetails])

  const handleGenerateInvite = async () => {
    if (!id || inviteLoading) return
    const targetId = id
    setInviteLoading(true)
    setInviteError(null)
    try {
      const res = await api.borrowers.invite(targetId, { expiresInHours: 72 })
      setInviteInfo({ code: res.data.invitationCode, expiresAt: res.data.expiresAt })
      setNotice('One-time borrower portal invitation generated.')
    } catch (err) {
      setInviteError(err instanceof Error ? err.message : 'Unable to generate invitation code')
    } finally {
      setInviteLoading(false)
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
          <span className="font-semibold">{error || 'Borrower not found'}</span>
        </div>
        <div className="flex gap-2">
          <button className={button} onClick={() => void loadDetails()}>
            <RefreshCw size={15} /> Retry
          </button>
          <button className={button} onClick={() => navigate('/manager/borrowers')}>
            Back to Borrowers
          </button>
        </div>
      </section>
    )
  }

  const { borrower, summary, cases, payments, promises, interactions, grievances } = details

  return (
    <div className="space-y-5">
      <section className={`${panel} p-5`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-bold text-[#172033]">{borrower.full_name}</h2>
              <Badge tone={borrower.borrower_status === 'disputed' ? 3 : borrower.borrower_status === 'resolved' ? 0 : 1}>
                {borrower.borrower_status}
              </Badge>
              <Badge tone={borrower.user_id ? 0 : 2}>
                {borrower.user_id ? 'Portal Account Linked' : 'Portal Unlinked'}
              </Badge>
            </div>
            <p className={`mt-1 ${muted}`}>
              Ref: {borrower.external_borrower_ref} · {borrower.city}, {borrower.state} · Created{' '}
              {formatDate(borrower.created_at)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {!borrower.user_id && (
              <button
                className={button}
                onClick={() => void handleGenerateInvite()}
                disabled={inviteLoading}
              >
                <KeyRound size={15} />
                {inviteLoading ? 'Generating...' : 'Generate Portal Invite'}
              </button>
            )}
            <button className={primary} onClick={() => setEditOpen(true)}>
              <Pencil size={15} /> Edit Borrower
            </button>
          </div>
        </div>

        {inviteError && (
          <div
            role="alert"
            className="mt-4 flex items-center gap-2 rounded-lg border border-[#f3c2c9] bg-[#fce9ea] p-3 text-sm text-[#a32840]"
          >
            <AlertCircle size={16} className="shrink-0" />
            <span>{inviteError}</span>
          </div>
        )}

        {inviteInfo && (
          <div className="mt-4 rounded-lg border border-[#a8d8ca] bg-[#eaf6f3] p-3 text-sm text-[#08685e]">
            <p className="font-semibold">
              One-time Invitation Code: <code className="rounded bg-white px-2 py-0.5">{inviteInfo.code}</code>
            </p>
            <p className="mt-1 text-xs">
              Expires {formatDate(inviteInfo.expiresAt)}. Share securely with the borrower for portal registration.
            </p>
          </div>
        )}
      </section>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {[
          ['Active Outstanding', money(summary.totalOutstanding)],
          ['Confirmed Payments', money(summary.totalConfirmedPaid)],
          ['Linked Cases', `${summary.activeCasesCount} active / ${summary.totalCases} total`],
          ['Active Promises', String(summary.activePromisesCount)],
          ['Open Grievances', String(summary.openGrievancesCount)],
        ].map(([label, value]) => (
          <section key={label} className={`${panel} p-4`}>
            <p className={`text-xs font-medium ${muted}`}>{label}</p>
            <p className="mt-1 text-lg font-bold tracking-tight">{value}</p>
          </section>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className={`${panel} p-5`}>
          <Heading title="Personal & Contact Details" />
          <dl className="mt-4 grid grid-cols-2 gap-4 break-words">
            {[
              ['Reference ID', borrower.external_borrower_ref],
              ['Preferred Language', borrower.preferred_language],
              ['Phone', borrower.phone],
              ['Email', borrower.email || '—'],
              ['Address', borrower.address_line || '—'],
              ['City / State', `${borrower.city}, ${borrower.state}`],
              ['Postal Code', borrower.postal_code || '—'],
              ['Status', borrower.borrower_status],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className={muted}>{label}</dt>
                <dd className="mt-1 font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className={`${panel} p-5`}>
          <Heading title="Linked Recovery Cases" description={`${cases.length} case(s) on file`} />
          {cases.length === 0 ? (
            <p className={`mt-4 ${muted}`}>No recovery cases linked to this borrower.</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full whitespace-nowrap text-left">
                <thead className="border-b border-[#e3e8ef] text-xs text-[#546277]">
                  <tr>
                    <th className="py-2 pr-3">Case Ref</th>
                    <th className="py-2 pr-3">Outstanding</th>
                    <th className="py-2 pr-3">DPD</th>
                    <th className="py-2 pr-3">Priority</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#edf0f4]">
                  {cases.map((c) => (
                    <tr key={c.id}>
                      <td className="py-2.5 pr-3 font-semibold">{c.case_reference}</td>
                      <td className="py-2.5 pr-3">{money(Number(c.outstanding_amount || 0))}</td>
                      <td className="py-2.5 pr-3">{c.overdue_days}d</td>
                      <td className="py-2.5 pr-3">
                        <Badge tone={c.priority === 'critical' || c.priority === 'high' ? 3 : c.priority === 'medium' ? 2 : 0}>
                          {c.priority} · {c.risk_score}
                        </Badge>
                      </td>
                      <td className="py-2.5">{c.case_status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className={`${panel} p-5`}>
          <Heading title="Payment History" description={`${payments.length} payment record(s)`} />
          {payments.length === 0 ? (
            <p className={`mt-4 ${muted}`}>No payment records found for this borrower.</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full whitespace-nowrap text-left">
                <thead className="border-b border-[#e3e8ef] text-xs text-[#546277]">
                  <tr>
                    <th className="py-2 pr-3">Reference</th>
                    <th className="py-2 pr-3">Amount</th>
                    <th className="py-2 pr-3">Method</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2">Gateway</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#edf0f4]">
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 pr-3 font-medium">{p.transaction_reference}</td>
                      <td className="py-2.5 pr-3 font-semibold">{money(Number(p.amount || 0))}</td>
                      <td className="py-2.5 pr-3 uppercase">{p.payment_method}</td>
                      <td className="py-2.5 pr-3">
                        <Badge tone={p.payment_status === 'confirmed' ? 0 : p.payment_status === 'failed' ? 3 : 2}>
                          {p.payment_status}
                        </Badge>
                      </td>
                      <td className={`py-2.5 ${muted}`}>
                        {p.verified_by_gateway ? 'Verified' : 'Unverified'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className={`${panel} p-5`}>
          <Heading title="Promise-to-Pay Records" description={`${promises.length} record(s)`} />
          {promises.length === 0 ? (
            <p className={`mt-4 ${muted}`}>No promise-to-pay records found.</p>
          ) : (
            <div className="mt-3 divide-y divide-[#edf0f4]">
              {promises.map((ptp) => (
                <div key={ptp.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div>
                    <p className="font-semibold">{money(Number(ptp.promised_amount || 0))}</p>
                    <p className={`text-xs ${muted}`}>Promised for {formatDate(ptp.promised_date)}</p>
                  </div>
                  <Badge tone={ptp.status === 'fulfilled' ? 0 : ptp.status === 'missed' ? 3 : 1}>
                    {ptp.status}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className={`${panel} p-5`}>
          <Heading title="Previous Interactions" description={`${interactions.length} logged event(s)`} />
          {interactions.length === 0 ? (
            <p className={`mt-4 ${muted}`}>No interactions logged yet.</p>
          ) : (
            <div className="mt-3 divide-y divide-[#edf0f4]">
              {interactions.map((item) => (
                <div key={item.id} className="py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">
                      {item.interaction_type} · {item.channel}
                    </span>
                    <span className={`text-xs ${muted}`}>
                      {formatRelativeTimestamp(item.interaction_at)}
                    </span>
                  </div>
                  {item.notes && <p className={`mt-1 text-sm ${muted}`}>{item.notes}</p>}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className={`${panel} p-5`}>
          <Heading title="Grievances & Disputes" description={`${grievances.length} record(s)`} />
          {grievances.length === 0 ? (
            <p className={`mt-4 ${muted}`}>No grievances or disputes raised.</p>
          ) : (
            <div className="mt-3 divide-y divide-[#edf0f4]">
              {grievances.map((g) => (
                <div key={g.id} className="py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{g.category.replace(/_/g, ' ')}</span>
                    <Badge tone={g.status === 'resolved' ? 0 : g.status === 'open' ? 3 : 2}>
                      {g.status}
                    </Badge>
                  </div>
                  <p className={`mt-1 text-sm ${muted}`}>{g.description}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {editOpen && (
        <BorrowerFormModal
          borrower={borrower}
          onClose={() => setEditOpen(false)}
          onSaved={(saved) => {
            setEditOpen(false)
            setNotice(`Borrower ${saved.full_name} updated.`)
            void loadDetails()
          }}
        />
      )}
    </div>
  )
}

