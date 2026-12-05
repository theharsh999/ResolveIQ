import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertCircle, Bell, CheckCircle2, LogOut, RefreshCw, ShieldCheck, UserCircle2 } from 'lucide-react'
import { Badge } from '@/components/common/Badge'
import { Heading } from '@/components/common/Heading'
import { useAuth } from '@/hooks/useAuth'
import { api } from '@/services/api'
import type {
  BorrowerLanguage,
  BorrowerNotificationsData,
  BorrowerRecord,
} from '@/types/api'
import { formatCaseLabel, formatDateTime } from '@/utils/caseFormat'
import { button, field, muted, panel, primary } from '@/utils/styles'

const LANGUAGES: BorrowerLanguage[] = [
  'Hindi',
  'English',
  'Marathi',
  'Gujarati',
  'Tamil',
  'Telugu',
  'Kannada',
  'Bengali',
]

export function BorrowerProfile() {
  const navigate = useNavigate()
  const { logout } = useAuth()

  const [borrower, setBorrower] = useState<BorrowerRecord | null>(null)
  const [notifications, setNotifications] = useState<BorrowerNotificationsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [addressLine, setAddressLine] = useState('')
  const [city, setCity] = useState('')
  const [stateName, setStateName] = useState('')
  const [postalCode, setPostalCode] = useState('')
  const [preferredLanguage, setPreferredLanguage] = useState<BorrowerLanguage>('English')
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null)

  const loadData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [dashRes, notifRes] = await Promise.all([
        api.borrowers.myDashboard(),
        api.borrowers.myNotifications(),
      ])
      const b = dashRes.data.borrower
      setBorrower(b)
      setNotifications(notifRes.data)
      setPhone(b.phone || '')
      setEmail(b.email || '')
      setAddressLine(b.address_line || '')
      setCity(b.city || '')
      setStateName(b.state || '')
      setPostalCode(b.postal_code || '')
      setPreferredLanguage(b.preferred_language || 'English')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load borrower profile')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const handleSave = async (e: FormEvent) => {
    e.preventDefault()
    if (saving || !borrower) return

    const digits = phone.replace(/\D/g, '')
    if (digits.length < 7 || digits.length > 15) {
      setFeedback({ ok: false, text: 'Phone number must contain 7 to 15 digits.' })
      return
    }
    if (!city.trim() || !stateName.trim()) {
      setFeedback({ ok: false, text: 'City and State are required.' })
      return
    }

    setSaving(true)
    setFeedback(null)
    try {
      const res = await api.borrowers.updateMyProfile({
        phone: phone.trim(),
        email: email.trim() || null,
        address_line: addressLine.trim() || null,
        city: city.trim(),
        state: stateName.trim(),
        postal_code: postalCode.trim() || null,
        preferred_language: preferredLanguage,
      })
      setBorrower(res.data)
      setFeedback({ ok: true, text: 'Profile and language preferences updated.' })
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to save profile changes',
      })
    } finally {
      setSaving(false)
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

  if (error || !borrower) {
    return (
      <section className={`${panel} space-y-4 p-5`}>
        <div role="alert" className="flex items-center gap-2 text-[#a32840]">
          <AlertCircle size={18} />
          <span className="font-semibold">{error || 'Borrower profile unavailable'}</span>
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
        <Heading title="My Profile & Language Preferences" />

        <div className="mt-4 flex items-center gap-3 rounded-lg bg-[#f8fafc] p-3">
          <span className="grid size-11 place-items-center rounded-full bg-[#e4f4ef] text-[#08776b]">
            <UserCircle2 size={22} />
          </span>
          <div>
            <p className="font-bold text-[#172033]">{borrower.full_name}</p>
            <p className={`text-xs ${muted}`}>
              Ref: {borrower.external_borrower_ref} · Status: {formatCaseLabel(borrower.borrower_status)}
            </p>
          </div>
        </div>

        <form className="mt-4 space-y-3" onSubmit={handleSave}>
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

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 font-semibold text-[#344054]">
              Phone *
              <input
                className={field}
                value={phone}
                disabled={saving}
                onChange={(e) => setPhone(e.target.value)}
                required
              />
            </label>
            <label className="grid gap-1 font-semibold text-[#344054]">
              Email
              <input
                type="email"
                className={field}
                value={email}
                disabled={saving}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
          </div>

          <label className="grid gap-1 font-semibold text-[#344054]">
            Address
            <input
              className={field}
              value={addressLine}
              disabled={saving}
              onChange={(e) => setAddressLine(e.target.value)}
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="grid gap-1 font-semibold text-[#344054]">
              City *
              <input
                className={field}
                value={city}
                disabled={saving}
                onChange={(e) => setCity(e.target.value)}
                required
              />
            </label>
            <label className="grid gap-1 font-semibold text-[#344054]">
              State *
              <input
                className={field}
                value={stateName}
                disabled={saving}
                onChange={(e) => setStateName(e.target.value)}
                required
              />
            </label>
            <label className="grid gap-1 font-semibold text-[#344054]">
              Postal Code
              <input
                className={field}
                value={postalCode}
                disabled={saving}
                onChange={(e) => setPostalCode(e.target.value)}
              />
            </label>
          </div>

          <label className="grid gap-1 font-semibold text-[#344054]">
            Preferred Language
            <select
              className={field}
              value={preferredLanguage}
              disabled={saving}
              onChange={(e) => setPreferredLanguage(e.target.value as BorrowerLanguage)}
            >
              {LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
          </label>

          <p className={`flex items-start gap-1.5 text-xs ${muted}`}>
            <ShieldCheck size={14} className="mt-0.5 shrink-0 text-[#08776b]" />
            <span>
              Your registered name, borrower reference ID, loan balances, and account status remain protected and cannot be edited directly.
            </span>
          </p>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <button
              type="button"
              className={button}
              onClick={async () => {
                await logout()
                navigate('/login', { replace: true })
              }}
            >
              <LogOut size={15} /> Sign out
            </button>
            <button type="submit" className={primary} disabled={saving}>
              {saving ? 'Saving...' : 'Save Contact & Language'}
            </button>
          </div>
        </form>
      </section>

      <section className={`${panel} p-5`}>
        <Heading
          title="Notifications & Account Updates"
          description="Repayment reminders, payment verifications, promises, and grievance updates."
        >
          <button className={button} onClick={() => void loadData()}>
            <RefreshCw size={14} /> Refresh
          </button>
        </Heading>

        <div className="mt-4 space-y-3">
          {(notifications?.updates || []).length === 0 &&
          (notifications?.dbNotifications || []).length === 0 ? (
            <p className={muted}>No account notifications right now.</p>
          ) : (
            <>
              {(notifications?.updates || []).map((u) => (
                <div key={u.id} className="rounded-lg border border-[#edf0f4] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-sm font-semibold text-[#172033]">
                      <Bell size={14} className="text-[#08776b]" />
                      {u.title}
                    </span>
                    <Badge tone={u.type.includes('overdue') ? 3 : 1}>
                      {formatCaseLabel(u.type)}
                    </Badge>
                  </div>
                  <p className={`mt-1 text-xs ${muted}`}>{u.detail}</p>
                  <p className={`mt-1 text-[11px] ${muted}`}>{formatDateTime(u.timestamp)}</p>
                </div>
              ))}

              {(notifications?.dbNotifications || []).map((n) => (
                <div key={n.id} className="rounded-lg border border-[#edf0f4] bg-[#f8fafc] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#172033]">
                      {formatCaseLabel(n.notification_type)}
                    </span>
                    <Badge tone={1}>{formatCaseLabel(n.delivery_status)}</Badge>
                  </div>
                  <p className="mt-1 text-sm text-[#344054]">{n.message_body}</p>
                  <p className={`mt-1 text-xs ${muted}`}>{formatDateTime(n.sent_at || n.created_at)}</p>
                </div>
              ))}
            </>
          )}

          {notifications && !notifications.supportsReadTracking && (
            <p className={`border-t border-[#edf0f4] pt-3 text-xs ${muted}`}>
              Note: Read/unread tracking is not stored in the current `notifications` database schema; notifications reflect delivery status and live account reminders.
            </p>
          )}
        </div>
      </section>
    </div>
  )
}

