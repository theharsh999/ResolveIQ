import { AppError } from '../../middleware/errorHandler.js'
import { handleDbError } from '../../services/dbService.js'
import { buildLanguageCue } from '../../utils/language.js'
import { formatBorrowerForRole } from '../borrowers/borrowers.service.js'
import { assertCaseAccess } from '../cases/cases.service.js'

export { buildLanguageCue }

export function buildCaseAssistantGuidance({
  caseRecord,
  borrower,
  promises = [],
  payments = [],
  interactions = [],
  grievances = [],
  complianceAlerts = [],
  storedRecommendations = [],
}) {
  const nowMs = Date.now()
  const todayIso = new Date().toISOString().slice(0, 10)

  const openGrievances = grievances.filter((g) => ['open', 'investigating'].includes(g.status))
  const unresolvedAlerts = complianceAlerts.filter((a) => ['open', 'in_review'].includes(a.status))
  const activePromises = promises.filter((p) => p.status === 'active')
  const pendingPayments = payments.filter((p) =>
    ['initiated', 'pending_verification'].includes(p.payment_status),
  )
  const latestInteraction = interactions[0] || null
  const hoursSinceLastInteraction = latestInteraction?.interaction_at
    ? (nowMs - new Date(latestInteraction.interaction_at).getTime()) / 3600_000
    : null

  const rules = []

  if (openGrievances.length > 0 || unresolvedAlerts.length > 0) {
    const reasons = []
    if (openGrievances.length > 0) {
      reasons.push(
        `${openGrievances.length} unresolved grievance(s) (${openGrievances.map((g) => g.category).join(', ')})`,
      )
    }
    if (unresolvedAlerts.length > 0) {
      reasons.push(
        `${unresolvedAlerts.length} open compliance alert(s) (${unresolvedAlerts.map((a) => a.alert_type).join(', ')})`,
      )
    }
    rules.push({
      id: `rule-compliance-${caseRecord.id}`,
      source: 'rule_based_engine',
      modelExecuted: false,
      confidence: null,
      priorityRank: 1,
      situationClassification: 'Compliance / Grievance Hold',
      recommendedAction: 'Pause routine collection calls and escalate for grievance/compliance review.',
      explanation: `Active safeguard triggered by ${reasons.join(' and ')}. Direct collection outreach before resolution risks regulatory non-compliance.`,
      suggestedChannel: 'internal_review',
      followupTiming: 'Hold collection outreach until compliance/grievance ticket resolves',
      complianceWarning: true,
      complianceNote: 'Do not pressure payment while balance or conduct is under active review.',
    })
  }

  if (pendingPayments.length > 0) {
    const totalPending = pendingPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0)
    rules.push({
      id: `rule-pending-pay-${caseRecord.id}`,
      source: 'rule_based_engine',
      modelExecuted: false,
      confidence: null,
      priorityRank: 2,
      situationClassification: 'Unverified Payment Pending',
      recommendedAction: 'Review pending payment status before making another collection request.',
      explanation: `${pendingPayments.length} payment(s) totaling ₹${totalPending.toLocaleString('en-IN')} are initiated or awaiting gateway verification.`,
      suggestedChannel: 'portal',
      followupTiming: 'Allow settlement window before sending another reminder',
      complianceWarning: false,
      complianceNote: 'Pending payments are not yet confirmed recovery; confirm status politely.',
    })
  }

  if (activePromises.length > 0) {
    const earliestPromise = [...activePromises].sort((a, b) =>
      String(a.promised_date).localeCompare(String(b.promised_date)),
    )[0]
    const isPastDuePromise = String(earliestPromise.promised_date) < todayIso
    rules.push({
      id: `rule-ptp-${earliestPromise.id}`,
      source: 'rule_based_engine',
      modelExecuted: false,
      confidence: null,
      priorityRank: 3,
      situationClassification: isPastDuePromise ? 'Promise Follow-up Due' : 'Active Promise Monitoring',
      recommendedAction: isPastDuePromise
        ? 'Conduct a courteous check-in and update the overdue promise-to-pay status.'
        : 'Review active promise-to-pay and send only a gentle pre-due reminder if needed.',
      explanation: isPastDuePromise
        ? `Committed payment of ₹${Number(earliestPromise.promised_amount).toLocaleString('en-IN')} was due on ${earliestPromise.promised_date} and remains marked active.`
        : `Borrower has an active promise of ₹${Number(earliestPromise.promised_amount).toLocaleString('en-IN')} due ${earliestPromise.promised_date}.`,
      suggestedChannel: caseRecord.recovery_channel === 'field' ? 'whatsapp' : caseRecord.recovery_channel,
      followupTiming: isPastDuePromise ? 'Today (courteous check-in)' : `On or 1 day before ${earliestPromise.promised_date}`,
      complianceWarning: false,
      complianceNote: 'Avoid duplicate calls when an active repayment date is already agreed.',
    })
  }

  if (hoursSinceLastInteraction !== null && hoursSinceLastInteraction < 24) {
    rules.push({
      id: `rule-cooldown-${caseRecord.id}`,
      source: 'rule_based_engine',
      modelExecuted: false,
      confidence: null,
      priorityRank: 4,
      situationClassification: 'Recent Outreach Cooldown',
      recommendedAction: 'Avoid repeated outreach within 24 hours; honor prior contact notes.',
      explanation: `Last logged ${latestInteraction.interaction_type} (${latestInteraction.channel}) occurred ${Math.max(1, Math.round(hoursSinceLastInteraction))}h ago${latestInteraction.outcome ? ` with outcome "${latestInteraction.outcome}"` : ''}.`,
      suggestedChannel: 'note',
      followupTiming: caseRecord.next_followup_at || 'Wait at least 24 hours from last outreach',
      complianceWarning: true,
      complianceNote: 'Excessive daily contact attempts can trigger harassment compliance alerts.',
    })
  }

  const nextFollowupMs = caseRecord.next_followup_at ? new Date(caseRecord.next_followup_at).getTime() : null
  if (nextFollowupMs && nextFollowupMs < nowMs && !['resolved', 'closed'].includes(caseRecord.case_status)) {
    rules.push({
      id: `rule-overdue-followup-${caseRecord.id}`,
      source: 'rule_based_engine',
      modelExecuted: false,
      confidence: null,
      priorityRank: 5,
      situationClassification: 'Overdue Scheduled Follow-up',
      recommendedAction: 'Complete the overdue scheduled follow-up or reschedule with a documented reason.',
      explanation: `Follow-up was scheduled for ${new Date(nextFollowupMs).toLocaleString('en-IN')} on a ${caseRecord.overdue_days} DPD case (₹${Number(caseRecord.outstanding_amount || 0).toLocaleString('en-IN')} outstanding).`,
      suggestedChannel: caseRecord.recovery_channel,
      followupTiming: 'Immediate during permitted daytime hours (08:00–19:00)',
      complianceWarning: false,
      complianceNote: 'Observe permitted outreach hours before initiating calls or field visits.',
    })
  }

  if (rules.length === 0 && !['resolved', 'closed'].includes(caseRecord.case_status)) {
    const isHighRisk = ['high', 'critical'].includes(caseRecord.priority) || Number(caseRecord.risk_score || 0) >= 70
    rules.push({
      id: `rule-standard-${caseRecord.id}`,
      source: 'rule_based_engine',
      modelExecuted: false,
      confidence: null,
      priorityRank: 6,
      situationClassification: isHighRisk ? 'Elevated Overdue Risk' : 'Routine Recovery Follow-up',
      recommendedAction: isHighRisk
        ? 'Offer a structured partial repayment plan or schedule a callback in the borrower’s preferred language.'
        : 'Send a courteous reminder detailing due amount and digital payment options.',
      explanation: `Case is ${caseRecord.overdue_days} days past due with risk score ${caseRecord.risk_score}/100 and ₹${Number(caseRecord.due_amount || 0).toLocaleString('en-IN')} currently due.`,
      suggestedChannel: caseRecord.recovery_channel,
      followupTiming: caseRecord.next_followup_at || 'Schedule follow-up within 48 hours',
      complianceWarning: false,
      complianceNote: 'Maintain empathetic, transparent communication and record the outcome.',
    })
  }

  const stored = (storedRecommendations || []).map((rec) => ({
    id: rec.id,
    source: 'stored_recommendation',
    modelExecuted: Boolean(rec.model_provider || rec.model_name),
    modelProvider: rec.model_provider || null,
    modelName: rec.model_name || null,
    confidence: rec.confidence !== null && rec.confidence !== undefined ? Number(rec.confidence) : null,
    situationClassification: rec.situation_classification,
    extractedReason: rec.extracted_reason || null,
    recommendedAction: rec.recommended_action,
    explanation: rec.explanation,
    complianceChecked: Boolean(rec.compliance_checked),
    complianceBlocked: Boolean(rec.compliance_blocked),
    complianceBlockReason: rec.compliance_block_reason || null,
    recommendationStatus: rec.recommendation_status,
    voiceNoteId: rec.voice_note_id || null,
    createdAt: rec.created_at,
  }))

  return {
    primaryRecommendation: rules[0] || null,
    ruleBasedRecommendations: rules,
    storedRecommendations: stored,
    languageGuidance: buildLanguageCue(borrower?.preferred_language),
    contextSnapshot: {
      overdueDays: caseRecord.overdue_days,
      outstandingAmount: Number(caseRecord.outstanding_amount || 0),
      dueAmount: Number(caseRecord.due_amount || 0),
      riskScore: caseRecord.risk_score,
      priority: caseRecord.priority,
      recoveryChannel: caseRecord.recovery_channel,
      openGrievancesCount: openGrievances.length,
      unresolvedComplianceAlertsCount: unresolvedAlerts.length,
      activePromisesCount: activePromises.length,
      pendingPaymentsCount: pendingPayments.length,
    },
  }
}

export async function getCaseAssistant(db, auth, caseId) {
  const caseRecord = await assertCaseAccess(db, auth, caseId)
  if (auth.role === 'borrower') {
    throw new AppError('Forbidden: recovery assistant guidance is not visible to borrowers', 403)
  }

  let alertsQuery = db
    .from('compliance_alerts')
    .select('*')
    .eq('case_id', caseId)
    .eq('organization_id', auth.organizationId)
    .order('created_at', { ascending: false })
  if (auth.role === 'agent') {
    alertsQuery = alertsQuery.eq('agent_id', auth.agentId)
  }

  const [borrowerRes, promisesRes, paymentsRes, interactionsRes, grievancesRes, alertsRes, recsRes] =
    await Promise.all([
      db
        .from('borrowers')
        .select('*')
        .eq('id', caseRecord.borrower_id)
        .eq('organization_id', auth.organizationId)
        .single(),
      db
        .from('promise_to_pay')
        .select('*')
        .eq('case_id', caseId)
        .eq('organization_id', auth.organizationId)
        .order('promised_date', { ascending: false }),
      db
        .from('payments')
        .select('*')
        .eq('case_id', caseId)
        .eq('organization_id', auth.organizationId)
        .order('created_at', { ascending: false }),
      db
        .from('case_interactions')
        .select('*')
        .eq('case_id', caseId)
        .eq('organization_id', auth.organizationId)
        .order('interaction_at', { ascending: false })
        .limit(10),
      db
        .from('grievances')
        .select('*')
        .eq('case_id', caseId)
        .eq('organization_id', auth.organizationId)
        .order('created_at', { ascending: false }),
      alertsQuery,
      db
        .from('ai_recommendations')
        .select('*')
        .eq('case_id', caseId)
        .eq('organization_id', auth.organizationId)
        .order('created_at', { ascending: false }),
    ])

  if (borrowerRes.error) handleDbError(borrowerRes.error, 'Failed to load borrower context')
  if (promisesRes.error) handleDbError(promisesRes.error, 'Failed to load promises')
  if (paymentsRes.error) handleDbError(paymentsRes.error, 'Failed to load payments')
  if (interactionsRes.error) handleDbError(interactionsRes.error, 'Failed to load interactions')
  if (grievancesRes.error) handleDbError(grievancesRes.error, 'Failed to load grievances')
  if (alertsRes.error) handleDbError(alertsRes.error, 'Failed to load compliance alerts')
  if (recsRes.error) handleDbError(recsRes.error, 'Failed to load AI recommendations')

  const borrower = formatBorrowerForRole(borrowerRes.data, auth.role)
  const guidance = buildCaseAssistantGuidance({
    caseRecord,
    borrower,
    promises: promisesRes.data || [],
    payments: paymentsRes.data || [],
    interactions: interactionsRes.data || [],
    grievances: grievancesRes.data || [],
    complianceAlerts: alertsRes.data || [],
    storedRecommendations: recsRes.data || [],
  })

  return {
    caseId: caseRecord.id,
    caseReference: caseRecord.case_reference,
    caseStatus: caseRecord.case_status,
    borrowerName: borrower.full_name,
    ...guidance,
  }
}

export async function getAgentAssistantQueue(db, auth) {
  if (!auth.agentId) return { items: [], ruleEngineActive: true, aiGenerationConfigured: false }

  const { data: casesData, error: casesErr } = await db
    .from('recovery_cases')
    .select('*, borrowers!fk_cases_org_borrower(id, full_name, preferred_language, city, state)')
    .eq('organization_id', auth.organizationId)
    .eq('assigned_agent_id', auth.agentId)
    .not('case_status', 'in', '("resolved","closed")')
    .order('risk_score', { ascending: false })

  if (casesErr) handleDbError(casesErr, 'Failed to load assigned cases for assistant')
  const cases = casesData || []
  if (cases.length === 0) {
    return { items: [], ruleEngineActive: true, aiGenerationConfigured: false }
  }

  const caseIds = cases.map((c) => c.id)

  const [promisesRes, paymentsRes, interactionsRes, grievancesRes, alertsRes, recsRes] =
    await Promise.all([
      db
        .from('promise_to_pay')
        .select('*')
        .in('case_id', caseIds)
        .eq('organization_id', auth.organizationId),
      db
        .from('payments')
        .select('*')
        .in('case_id', caseIds)
        .eq('organization_id', auth.organizationId),
      db
        .from('case_interactions')
        .select('*')
        .in('case_id', caseIds)
        .eq('organization_id', auth.organizationId)
        .order('interaction_at', { ascending: false }),
      db
        .from('grievances')
        .select('*')
        .in('case_id', caseIds)
        .eq('organization_id', auth.organizationId),
      db
        .from('compliance_alerts')
        .select('*')
        .in('case_id', caseIds)
        .eq('organization_id', auth.organizationId)
        .eq('agent_id', auth.agentId),
      db
        .from('ai_recommendations')
        .select('*')
        .in('case_id', caseIds)
        .eq('organization_id', auth.organizationId)
        .order('created_at', { ascending: false }),
    ])

  if (promisesRes.error) handleDbError(promisesRes.error, 'Failed to load promises for assistant')
  if (paymentsRes.error) handleDbError(paymentsRes.error, 'Failed to load payments for assistant')
  if (interactionsRes.error) handleDbError(interactionsRes.error, 'Failed to load interactions for assistant')
  if (grievancesRes.error) handleDbError(grievancesRes.error, 'Failed to load grievances for assistant')
  if (alertsRes.error) handleDbError(alertsRes.error, 'Failed to load compliance alerts for assistant')
  if (recsRes.error) handleDbError(recsRes.error, 'Failed to load stored recommendations for assistant')

  const groupByCase = (rows) => {
    const map = new Map()
    for (const r of rows || []) {
      const list = map.get(r.case_id) || []
      list.push(r)
      map.set(r.case_id, list)
    }
    return map
  }

  const promisesMap = groupByCase(promisesRes.data)
  const paymentsMap = groupByCase(paymentsRes.data)
  const interactionsMap = groupByCase(interactionsRes.data)
  const grievancesMap = groupByCase(grievancesRes.data)
  const alertsMap = groupByCase(alertsRes.data)
  const recsMap = groupByCase(recsRes.data)

  const items = cases
    .map((caseRecord) => {
      const borrower = caseRecord.borrowers
      const guidance = buildCaseAssistantGuidance({
        caseRecord,
        borrower,
        promises: promisesMap.get(caseRecord.id) || [],
        payments: paymentsMap.get(caseRecord.id) || [],
        interactions: interactionsMap.get(caseRecord.id) || [],
        grievances: grievancesMap.get(caseRecord.id) || [],
        complianceAlerts: alertsMap.get(caseRecord.id) || [],
        storedRecommendations: recsMap.get(caseRecord.id) || [],
      })
      return {
        caseId: caseRecord.id,
        caseReference: caseRecord.case_reference,
        loanAccountNumber: caseRecord.loan_account_number,
        caseStatus: caseRecord.case_status,
        nextFollowupAt: caseRecord.next_followup_at,
        borrowerId: caseRecord.borrower_id,
        borrowerName: borrower?.full_name || 'Borrower',
        borrowerLocation: borrower ? `${borrower.city}, ${borrower.state}` : null,
        ...guidance,
      }
    })
    .sort((a, b) => {
      const rankDiff =
        (a.primaryRecommendation?.priorityRank ?? 99) - (b.primaryRecommendation?.priorityRank ?? 99)
      if (rankDiff !== 0) return rankDiff
      return Number(b.contextSnapshot.riskScore || 0) - Number(a.contextSnapshot.riskScore || 0)
    })

  return {
    items,
    ruleEngineActive: true,
    aiGenerationConfigured: false,
  }
}

