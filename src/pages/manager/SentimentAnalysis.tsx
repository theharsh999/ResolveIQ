import { Heading } from '@/components/common/Heading'
import { sentimentCities } from '@/data/demo'
import { muted, panel } from '@/utils/styles'

export function SentimentAnalysis() {
  return (
    <section className={`${panel} p-5`}>
      <Heading
        title="Regional Repayment Sentiment"
        description="Illustrative borrower sentiment by city and state."
      />
      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {sentimentCities.map(([city, state, score]) => (
          <div className="rounded-lg border border-[#e3e8ef] p-4" key={city}>
            <h3 className="font-semibold">
              {city}, {state}
            </h3>
            <progress
              aria-label={`${city} positive sentiment`}
              max={100}
              value={score}
              className="mt-3 w-full accent-[#0d9488]"
            />
            <p className={muted}>{score}% positive repayment sentiment</p>
          </div>
        ))}
      </div>
    </section>
  )
}

