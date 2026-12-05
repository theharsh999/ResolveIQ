import { useNavigate } from 'react-router-dom'
import { CaseTable } from '@/components/cases/CaseTable'
import { Heading } from '@/components/common/Heading'
import { recommendation } from '@/data/demo'
import { useRecoveryDemo } from '@/hooks/useRecoveryDemo'
import { panel } from '@/utils/styles'

export function AIInsights() {
  const navigate = useNavigate()
  const { rows } = useRecoveryDemo()

  return (
    <>
      <section className={`${panel} p-5`}>
        <Heading
          title="Recommendations awaiting review"
          description="Sample suggestions only. Review borrower context before acting."
        />
        <p className="mt-4 rounded-lg bg-[#eaf6f3] p-4 font-semibold text-[#08685e]">
          {recommendation}
        </p>
      </section>
      <CaseTable
        title="Priority cases"
        rows={rows.filter((c) => c.score >= 80)}
        open={(c) => navigate(`/manager/cases/${c.id}`)}
      />
    </>
  )
}

