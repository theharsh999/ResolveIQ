import { Badge } from '@/components/common/Badge'
import { Heading } from '@/components/common/Heading'
import { recommendation, risks } from '@/data/demo'
import type { RecoveryCase } from '@/types/recovery'
import { money } from '@/utils/format'
import { button, muted, panel } from '@/utils/styles'

export function CaseOverview({
  borrower: c,
  schedule,
}: {
  borrower: RecoveryCase
  schedule: () => void
}) {
  const salaryDelay = c.id.endsWith('1042')
  const dispute = c.status === 'Escalated'
  const promised = c.status === 'Promise to Pay'
  const reason = salaryDelay
    ? 'Salary payment delayed'
    : dispute
      ? 'Balance disputed; cause of missed payment unconfirmed'
      : promised
        ? 'Borrower requested more time; cause unconfirmed'
        : 'No reason recorded'

  const suggestion = salaryDelay
    ? recommendation
    : dispute
      ? 'Review the balance dispute before planning any recovery outreach.'
      : promised
        ? 'Verify the agreed payment date and the borrower’s preferred reminder channel.'
        : 'Confirm the borrower’s circumstances and preferred contact channel before agreeing on a next step.'

  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-2">
      <section className={`${panel} p-5`}>
        <Heading title="Borrower Information" />
        <dl className="mt-4 grid grid-cols-2 gap-4 break-words">
          {[
            ['Borrower ID', `BR-${c.id.split('-').at(-1)}`],
            ['Loan type', 'Personal loan'],
            ['Outstanding balance', money(c.amount)],
            ['Days past due', `${c.dpd} days`],
            ['Email', c.email],
            ['Preferred language', ['Pune', 'Nagpur'].includes(c.city) ? 'Marathi' : 'Hindi'],
            ['Case status', c.status],
            ['Next follow-up', c.next],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className={muted}>{k}</dt>
              <dd className="mt-1 font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className={`${panel} p-5`}>
        <Heading
          title="AI Risk Assessment"
          description="Illustrative assessment, not a live score."
        >
          <Badge tone={risks.indexOf(c.risk)}>{c.risk} Risk</Badge>
        </Heading>
        <p className="mt-3 text-3xl font-bold">
          {c.score}
          <span className={`text-base ${muted}`}> / 100</span>
        </p>
        <progress
          className="mt-2 w-full accent-[#0d9488]"
          max={100}
          value={c.score}
          aria-label="Sample risk score"
        />
        <ul className={`mt-3 list-disc space-y-1 pl-5 ${muted}`}>
          <li>Repayment is {c.dpd} days past due.</li>
          <li>
            {dispute
              ? 'Balance remains disputed.'
              : promised
                ? 'A promise to pay is recorded, but payment is not confirmed.'
                : salaryDelay
                  ? 'Borrower reported a temporary cash-flow issue.'
                  : 'Available notes do not establish why repayment was missed.'}
          </li>
        </ul>
      </section>

      <section className={`${panel} p-5`}>
        <Heading
          title="Borrower Situation"
          description="Case notes and AI interpretation are shown separately."
        />
        <p className="mt-4">
          <b>Sample case note:</b> {reason}.
        </p>
        <p className="mt-2">
          <b>Inferred sentiment:</b>{' '}
          {salaryDelay ? 'Concerned · 89% sample confidence' : 'Insufficient evidence'}
        </p>
        {salaryDelay && (
          <p className="mt-2">
            <b>Requested callback:</b> After 6 PM
          </p>
        )}
      </section>

      <section className="rounded-xl border border-[#b7ded5] bg-[#eaf6f3] p-5">
        <Heading title="AI Next Best Action">
          <Badge tone={2}>Human approval required</Badge>
        </Heading>
        <p className="mt-3 font-semibold text-[#08685e]">{suggestion}</p>
        <p className="mt-2">
          {dispute
            ? 'Verify the statement and record the outcome for review.'
            : 'Review the sample case notes before recording a follow-up.'}
        </p>
        {!dispute && (
          <button className={`${button} mt-3`} onClick={schedule}>
            Schedule Callback
          </button>
        )}
      </section>
    </div>
  )
}

