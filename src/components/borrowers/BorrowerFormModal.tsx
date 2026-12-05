import { useState, type FormEvent } from 'react'
import { AlertCircle } from 'lucide-react'
import { Modal } from '@/components/common/Modal'
import { api } from '@/services/api'
import type {
  BorrowerLanguage,
  BorrowerRecord,
  BorrowerStatus,
} from '@/types/api'
import { button, field, muted, primary } from '@/utils/styles'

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

const STATUSES: BorrowerStatus[] = ['active', 'resolved', 'disputed', 'inactive']

export function BorrowerFormModal({
  borrower,
  onClose,
  onSaved,
}: {
  borrower?: BorrowerRecord | null
  onClose: () => void
  onSaved: (saved: BorrowerRecord, mode: 'create' | 'edit') => void
}) {
  const isEdit = Boolean(borrower)

  const [externalRef, setExternalRef] = useState(borrower?.external_borrower_ref || '')
  const [fullName, setFullName] = useState(borrower?.full_name || '')
  const [phone, setPhone] = useState(borrower?.phone || '')
  const [email, setEmail] = useState(borrower?.email || '')
  const [addressLine, setAddressLine] = useState(borrower?.address_line || '')
  const [city, setCity] = useState(borrower?.city || '')
  const [stateName, setStateName] = useState(borrower?.state || '')
  const [postalCode, setPostalCode] = useState(borrower?.postal_code || '')
  const [preferredLanguage, setPreferredLanguage] = useState<BorrowerLanguage>(
    borrower?.preferred_language || 'Hindi',
  )
  const [borrowerStatus, setBorrowerStatus] = useState<BorrowerStatus>(
    borrower?.borrower_status || 'active',
  )

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const validate = (): string | null => {
    if (!isEdit && !externalRef.trim()) return 'Borrower reference ID is required.'
    if (!fullName.trim()) return 'Full name is required.'
    const digits = phone.replace(/\D/g, '')
    if (digits.length < 7 || digits.length > 15) {
      return 'Phone number must contain 7 to 15 digits.'
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return 'Please enter a valid email address.'
    }
    if (!city.trim()) return 'City is required.'
    if (!stateName.trim()) return 'State is required.'
    return null
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (submitting) return

    const validationError = validate()
    if (validationError) {
      setError(validationError)
      return
    }

    setError(null)
    setSubmitting(true)

    try {
      if (isEdit && borrower) {
        const res = await api.borrowers.update(borrower.id, {
          full_name: fullName.trim(),
          phone: phone.trim(),
          email: email.trim() || null,
          address_line: addressLine.trim() || null,
          city: city.trim(),
          state: stateName.trim(),
          postal_code: postalCode.trim() || null,
          preferred_language: preferredLanguage,
          borrower_status: borrowerStatus,
        })
        onSaved(res.data, 'edit')
      } else {
        const res = await api.borrowers.create({
          external_borrower_ref: externalRef.trim(),
          full_name: fullName.trim(),
          phone: phone.trim(),
          email: email.trim() || undefined,
          address_line: addressLine.trim() || undefined,
          city: city.trim(),
          state: stateName.trim(),
          postal_code: postalCode.trim() || undefined,
          preferred_language: preferredLanguage,
          borrower_status: borrowerStatus,
        })
        onSaved(res.data, 'create')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save borrower')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal title={isEdit ? 'Edit Borrower' : 'Add Borrower'} close={onClose}>
      <form className="space-y-3.5" onSubmit={handleSubmit}>
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-[#f3c2c9] bg-[#fce9ea] p-3 text-sm text-[#a32840]"
          >
            <AlertCircle size={17} className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 font-semibold text-[#344054]">
            Reference ID *
            <input
              name="external_borrower_ref"
              className={`${field} ${isEdit ? 'bg-slate-100 text-[#546277]' : ''}`}
              placeholder="e.g. BR-2045"
              value={externalRef}
              onChange={(e) => setExternalRef(e.target.value)}
              disabled={isEdit || submitting}
              required={!isEdit}
            />
          </label>
          <label className="grid gap-1 font-semibold text-[#344054]">
            Full Name *
            <input
              name="full_name"
              className={field}
              placeholder="e.g. Priya Nair"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              disabled={submitting}
              required
            />
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 font-semibold text-[#344054]">
            Phone *
            <input
              name="phone"
              className={field}
              placeholder="+91-9876543210"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              disabled={submitting}
              required
            />
          </label>
          <label className="grid gap-1 font-semibold text-[#344054]">
            Email
            <input
              name="email"
              type="email"
              className={field}
              placeholder="borrower@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={submitting}
            />
          </label>
        </div>

        <label className="grid gap-1 font-semibold text-[#344054]">
          Address
          <input
            name="address_line"
            className={field}
            placeholder="Street address"
            value={addressLine}
            onChange={(e) => setAddressLine(e.target.value)}
            disabled={submitting}
          />
        </label>

        <div className="grid gap-3 sm:grid-cols-3">
          <label className="grid gap-1 font-semibold text-[#344054]">
            City *
            <input
              name="city"
              className={field}
              placeholder="Mumbai"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              disabled={submitting}
              required
            />
          </label>
          <label className="grid gap-1 font-semibold text-[#344054]">
            State *
            <input
              name="state"
              className={field}
              placeholder="Maharashtra"
              value={stateName}
              onChange={(e) => setStateName(e.target.value)}
              disabled={submitting}
              required
            />
          </label>
          <label className="grid gap-1 font-semibold text-[#344054]">
            Postal Code
            <input
              name="postal_code"
              className={field}
              placeholder="400001"
              value={postalCode}
              onChange={(e) => setPostalCode(e.target.value)}
              disabled={submitting}
            />
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 font-semibold text-[#344054]">
            Preferred Language
            <select
              name="preferred_language"
              className={field}
              value={preferredLanguage}
              onChange={(e) => setPreferredLanguage(e.target.value as BorrowerLanguage)}
              disabled={submitting}
            >
              {LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 font-semibold text-[#344054]">
            Status
            <select
              name="borrower_status"
              className={field}
              value={borrowerStatus}
              onChange={(e) => setBorrowerStatus(e.target.value as BorrowerStatus)}
              disabled={submitting}
            >
              {STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st.charAt(0).toUpperCase() + st.slice(1)}
                </option>
              ))}
            </select>
          </label>
        </div>

        <p className={`text-xs ${muted}`}>
          {isEdit
            ? 'Reference ID, organization ownership, and linked auth ID are protected and cannot be changed.'
            : 'Created borrowers are scoped to your organization and recorded in the audit log.'}
        </p>

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className={button} onClick={onClose} disabled={submitting}>
            Cancel
          </button>
          <button type="submit" className={primary} disabled={submitting}>
            {submitting ? 'Saving...' : isEdit ? 'Save changes' : 'Create borrower'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

