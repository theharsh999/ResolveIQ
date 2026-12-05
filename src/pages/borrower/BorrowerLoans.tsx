import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertCircle, ArrowRight, RefreshCw } from 'lucide-react'
import { Badge } from '@/components/common/Badge'
import { Heading } from '@/components/common/Heading'
import { api } from '@/services/api'
import type { RecoveryCaseListItem } from '@/types/api'
import { caseStatusTone, formatCaseLabel, formatShortDate } from '@/utils/caseFormat'
import { money } from '@/utils/format'
import { button, muted, panel, primary } from '@/utils/styles'

export function BorrowerLoans() {
  const navigate = useNavigate()
  const [loans, setLoans] = useState<RecoveryCaseListItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadLoans = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await api.cases.list({ page: 1, limit: 25 })
      setLoans(res.data || [])
    } catch (err) {
      setLoans([])
      setError(err instanceof Error ? err.message : 'Unable to load your loans')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadLoans()
  }, [loadLoans])

  if (loading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className={`${panel} h-28 animate-pulse p-5`} />
        ))}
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
        <button className={button} onClick={() => void loadLoans()}>
          <RefreshCw size={15} /> Retry
        </button>
      </section>
    )
  }

  return (
    <section className={`${panel} p-5`}>
      <Heading
        title="My Loans & Recovery Cases"
        description="Only loans linked to your verified borrower profile are displayed."
      />

      {loans.length === 0 ? (
        <p className={`mt-4 ${muted}`}>No loan or recovery accounts are linked to your profile.</p>
      ) : (
        <div className="mt-4 space-y-3">
          {loans.map((loan) => (
            <div
              key={loan.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#e3e8ef] p-4 hover:bg-[#f8fbfd]"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold text-[#172033]">{loan.case_reference}</h3>
                  <Badge tone={caseStatusTone(loan.case_status)}>
                    {formatCaseLabel(loan.case_status)}
                  </Badge>
                  {loan.overdue_days > 0 && (
                    <Badge tone={3}>{loan.overdue_days} days past due</Badge>
                  )}
                </div>
                <p className={`text-sm ${muted}`}>
                  Loan Account: {loan.loan_account_number} · Due Now:{' '}
                  <b className="text-[#172033]">{money(Number(loan.due_amount || 0))}</b>
                  {loan.next_followup_at
                    ? ` · Next Reminder: ${formatShortDate(loan.next_followup_at)}`
                    : ''}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <div className="text-right">
                  <p className={`text-xs ${muted}`}>Outstanding Balance</p>
                  <p className="text-lg font-bold text-[#172033]">
                    {money(Number(loan.outstanding_amount || 0))}
                  </p>
                </div>
                <button
                  className={primary}
                  onClick={() => navigate(`/borrower/loans/${loan.id}`)}
                >
                  View Loan <ArrowRight size={15} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

