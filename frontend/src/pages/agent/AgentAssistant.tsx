import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertCircle, Info, RefreshCw } from 'lucide-react'
import { CaseAssistantCard } from '@/components/agent/CaseAssistantCard'
import { Heading } from '@/components/common/Heading'
import { api } from '@/services/api'
import type { AgentAssistantQueueData } from '@/types/api'
import { button, muted, panel } from '@/utils/styles'

export function AgentAssistant() {
  const navigate = useNavigate()
  const [data, setData] = useState<AgentAssistantQueueData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadAssistant = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await api.agents.myAssistant()
      setData(res.data)
    } catch (err) {
      setData(null)
      setError(err instanceof Error ? err.message : 'Failed to load AI recovery assistant')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadAssistant()
  }, [loadAssistant])

  if (loading) {
    return (
      <div className="space-y-4">
        <div className={`${panel} h-24 animate-pulse p-5`} />
        <div className={`${panel} h-64 animate-pulse p-5`} />
      </div>
    )
  }

  if (error || !data) {
    return (
      <section className={`${panel} space-y-4 p-5`}>
        <div role="alert" className="flex items-center gap-2 text-[#a32840]">
          <AlertCircle size={18} />
          <span className="font-semibold">{error || 'Unable to load assistant queue'}</span>
        </div>
        <button className={button} onClick={() => void loadAssistant()}>
          <RefreshCw size={15} /> Retry
        </button>
      </section>
    )
  }

  return (
    <div className="space-y-5">
      <section className={`${panel} p-5`}>
        <Heading
          title="Situation-Aware Recovery Guidance"
          description="Ordered by compliance safeguards, pending payment checks, active promises, and overdue priority."
        >
          <button className={button} onClick={() => void loadAssistant()}>
            <RefreshCw size={14} /> Refresh
          </button>
        </Heading>
        <div className="mt-3 flex items-start gap-2 rounded-lg border border-[#dce3eb] bg-[#f8fafc] p-3 text-xs text-[#344054]">
          <Info size={15} className="mt-0.5 shrink-0 text-[#08776b]" />
          <span>
            Live recommendations combine stored database records (`ai_recommendations`) with a deterministic, compliance-first rule engine (`aiGenerationConfigured: false`). Confidence scores are shown only where stored in the database and are never fabricated.
          </span>
        </div>
      </section>

      {data.items.length === 0 ? (
        <section className={`${panel} p-6`}>
          <p className={muted}>
            No active assigned cases require recovery guidance right now.
          </p>
        </section>
      ) : (
        <div className="space-y-4">
          {data.items.map((item) => (
            <CaseAssistantCard
              key={item.caseId}
              guidance={item}
              onOpenCase={(caseId) => navigate(`/agent/cases/${caseId}`)}
            />
          ))}
        </div>
      )}
    </div>
  )
}

