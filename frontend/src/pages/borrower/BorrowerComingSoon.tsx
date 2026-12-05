import { ShieldCheck, Wallet } from 'lucide-react'
import { Badge } from '@/components/common/Badge'
import { muted, panel } from '@/utils/styles'

export function BorrowerComingSoon() {
  return (
    <section className={`${panel} space-y-4 p-6`}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-lg bg-[#e9f1ff] text-[#24549a]">
            <Wallet size={20} />
          </span>
          <div>
            <h1 className="text-lg font-bold">Borrower Self-Service Portal</h1>
            <p className={muted}>Route `/borrower/*` is reserved for borrower resolution.</p>
          </div>
        </div>
        <Badge tone={2}>Coming in later phase</Badge>
      </div>
      <p className={muted}>
        Upcoming capabilities: repayment plan options, payment gateway confirmation, promise-to-pay
        requests, and multilingual voice-note submission.
      </p>
      <div className="flex items-center gap-2 text-sm text-[#08776b]">
        <ShieldCheck size={16} />
        <span>Portal route ready for Phase 3+ implementation.</span>
      </div>
    </section>
  )
}

