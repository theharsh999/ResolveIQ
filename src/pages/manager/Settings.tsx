import { Heading } from '@/components/common/Heading'
import { RangeSelect } from '@/components/common/RangeSelect'
import { useRecoveryDemo } from '@/hooks/useRecoveryDemo'
import { panel } from '@/utils/styles'

export function Settings() {
  const { range, setRange } = useRecoveryDemo()

  return (
    <section className={`${panel} p-5`}>
      <Heading
        title="Workspace preferences"
        description="Changes apply to this demo session only."
      />
      <div className="mt-4 flex flex-wrap items-center gap-3">
        Default reporting range <RangeSelect value={range} onChange={setRange} />
      </div>
    </section>
  )
}

