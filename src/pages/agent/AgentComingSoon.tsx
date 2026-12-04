import { MapPin, Smartphone } from 'lucide-react'
import { Badge } from '@/components/common/Badge'
import { muted, panel } from '@/utils/styles'

export function AgentComingSoon() {
  return (
    <section className={`${panel} space-y-4 p-6`}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-lg bg-[#e5f5f0] text-[#076b5b]">
            <Smartphone size={20} />
          </span>
          <div>
            <h1 className="text-lg font-bold">Field Agent Mobile Interface</h1>
            <p className={muted}>Route `/agent/*` is reserved for the mobile agent portal.</p>
          </div>
        </div>
        <Badge tone={2}>Coming in later phase</Badge>
      </div>
      <p className={muted}>
        Upcoming capabilities: mobile-first worklist, GPS visit check-in, offline queue sync, and
        field interaction logging.
      </p>
      <div className="flex items-center gap-2 text-sm text-[#08776b]">
        <MapPin size={16} />
        <span>Portal route ready for Phase 3+ implementation.</span>
      </div>
    </section>
  )
}

