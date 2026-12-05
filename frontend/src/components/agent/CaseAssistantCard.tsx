import { AlertTriangle, Languages, ShieldAlert, Sparkles } from 'lucide-react'
import { Badge } from '@/components/common/Badge'
import type { CaseAssistantData } from '@/types/api'
import { formatCaseLabel, formatDateTime } from '@/utils/caseFormat'
import { money } from '@/utils/format'
import { muted, panel } from '@/utils/styles'

export function CaseAssistantCard({
  guidance,
  onOpenCase,
}: {
  guidance: CaseAssistantData
  onOpenCase?: (caseId: string) => void
}) {
  const { primaryRecommendation, ruleBasedRecommendations, storedRecommendations, languageGuidance, contextSnapshot } =
    guidance

  return (
    <section className={`${panel} space-y-4 p-5`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Sparkles size={17} className="text-[#08776b]" />
            <h3 className="text-base font-bold text-[#172033]">
              {guidance.caseReference} · {guidance.borrowerName}
            </h3>
            <Badge tone={1}>{formatCaseLabel(guidance.caseStatus)}</Badge>
            <Badge tone={contextSnapshot.riskScore >= 70 ? 3 : 2}>
              Risk {contextSnapshot.riskScore}/100
            </Badge>
          </div>
          <p className={`mt-1 text-xs ${muted}`}>
            Outstanding {money(contextSnapshot.outstandingAmount)} · {contextSnapshot.overdueDays} DPD
            {guidance.borrowerLocation ? ` · ${guidance.borrowerLocation}` : ''}
          </p>
        </div>

        {onOpenCase && (
          <button
            className="text-sm font-semibold text-[#08776b] hover:underline"
            onClick={() => onOpenCase(guidance.caseId)}
          >
            Open Case Workspace →
          </button>
        )}
      </div>

      {primaryRecommendation && (
        <div
          className={`rounded-xl border p-4 ${
            primaryRecommendation.complianceWarning
              ? 'border-[#f3c2c9] bg-[#fff8f8]'
              : 'border-[#b7ded5] bg-[#eaf6f3]'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {primaryRecommendation.complianceWarning ? (
                <ShieldAlert size={16} className="text-[#a32840]" />
              ) : (
                <Sparkles size={16} className="text-[#08685e]" />
              )}
              <span className="font-bold text-[#172033]">
                {primaryRecommendation.situationClassification}
              </span>
            </div>
            <Badge tone={primaryRecommendation.complianceWarning ? 3 : 0}>
              Rule-Based Engine · No LLM Executed
            </Badge>
          </div>

          <p className="mt-2 font-semibold text-[#08685e]">
            Next Best Action: {primaryRecommendation.recommendedAction}
          </p>
          <p className="mt-1 text-sm text-[#344054]">
            <b>Why:</b> {primaryRecommendation.explanation}
          </p>
          <div className={`mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs ${muted}`}>
            <span>
              <b>Suggested Channel:</b> {formatCaseLabel(primaryRecommendation.suggestedChannel)}
            </span>
            <span>
              <b>Follow-up Timing:</b> {primaryRecommendation.followupTiming}
            </span>
          </div>
          <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-[#546277]">
            <AlertTriangle size={13} className="shrink-0 text-[#9a630f]" />
            <span>{primaryRecommendation.complianceNote}</span>
          </p>
        </div>
      )}

      {ruleBasedRecommendations.length > 1 && (
        <div className="space-y-2">
          <p className={`text-xs font-bold uppercase tracking-wide ${muted}`}>
            Additional Context Signals ({ruleBasedRecommendations.length - 1})
          </p>
          {ruleBasedRecommendations.slice(1).map((rule) => (
            <div key={rule.id} className="rounded-lg border border-[#edf0f4] p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-[#172033]">{rule.situationClassification}</span>
                <Badge tone={rule.complianceWarning ? 3 : 1}>Rule-Based Signal</Badge>
              </div>
              <p className="mt-1 text-[#344054]">{rule.recommendedAction}</p>
              <p className={`mt-1 text-xs ${muted}`}>{rule.explanation}</p>
            </div>
          ))}
        </div>
      )}

      {storedRecommendations.length > 0 && (
        <div className="space-y-2">
          <p className={`text-xs font-bold uppercase tracking-wide ${muted}`}>
            Stored Database Recommendations (`ai_recommendations`)
          </p>
          {storedRecommendations.map((rec) => (
            <div key={rec.id} className="rounded-lg border border-[#dce3eb] bg-[#f8fafc] p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-[#172033]">{rec.situationClassification}</span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone={rec.complianceBlocked ? 3 : 2}>
                    {rec.modelProvider || 'stored'} {rec.modelName ? `· ${rec.modelName}` : ''}
                  </Badge>
                  {rec.confidence !== null && (
                    <Badge tone={1}>{(rec.confidence * 100).toFixed(0)}% stored confidence</Badge>
                  )}
                </div>
              </div>
              <p className="mt-1 font-medium text-[#08685e]">{rec.recommendedAction}</p>
              <p className={`mt-1 text-xs ${muted}`}>{rec.explanation}</p>
              <p className={`mt-1 text-xs ${muted}`}>
                Status: {formatCaseLabel(rec.recommendationStatus)} · Recorded {formatDateTime(rec.createdAt)}
              </p>
            </div>
          ))}
        </div>
      )}

      <div className="rounded-lg border border-[#edf0f4] bg-[#f8fafc] p-3 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 font-semibold text-[#172033]">
            <Languages size={15} className="text-[#08776b]" />
            Language Preference: {languageGuidance.preferredLanguage}
          </span>
          <Badge tone={1}>Static Template · Not LLM Translation</Badge>
        </div>
        <p className="mt-1.5 text-sm italic text-[#344054]">“{languageGuidance.sampleOpener}”</p>
        <p className={`mt-1 text-xs ${muted}`}>{languageGuidance.guidance}</p>
      </div>
    </section>
  )
}

