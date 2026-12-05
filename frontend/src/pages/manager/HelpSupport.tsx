import { Heading } from '@/components/common/Heading'
import { muted, panel } from '@/utils/styles'

const faqs = [
  [
    'How do I find a case?',
    'Use global search or filter the Borrowers and Recovery Cases tables.',
  ],
  [
    'Does this workspace store or send information?',
    'No. Demo changes stay in memory until the page reloads, and no borrowers are contacted.',
  ],
]

export function HelpSupport() {
  return (
    <section className={`${panel} space-y-3 p-5`}>
      <Heading title="ResolveIQ Help" />
      {faqs.map(([q, a]) => (
        <details key={q} className="rounded-lg border border-[#e3e8ef] px-3">
          <summary className="min-h-11 py-3 font-semibold">{q}</summary>
          <p className={`pb-3 ${muted}`}>{a}</p>
        </details>
      ))}
    </section>
  )
}

