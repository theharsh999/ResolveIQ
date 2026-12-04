import { createBrowserRouter, Navigate } from 'react-router-dom'
import { AgentLayout } from '@/layouts/AgentLayout'
import { BorrowerLayout } from '@/layouts/BorrowerLayout'
import { ManagerLayout } from '@/layouts/ManagerLayout'
import { AgentComingSoon } from '@/pages/agent/AgentComingSoon'
import { BorrowerComingSoon } from '@/pages/borrower/BorrowerComingSoon'
import { AgentAllocation } from '@/pages/manager/AgentAllocation'
import { AIInsights } from '@/pages/manager/AIInsights'
import { Analytics } from '@/pages/manager/Analytics'
import { AuditLogs } from '@/pages/manager/AuditLogs'
import { Borrowers } from '@/pages/manager/Borrowers'
import { CaseDetail } from '@/pages/manager/CaseDetail'
import { ComplianceCenter } from '@/pages/manager/ComplianceCenter'
import { HelpSupport } from '@/pages/manager/HelpSupport'
import { Overview } from '@/pages/manager/Overview'
import { PaymentTracking } from '@/pages/manager/PaymentTracking'
import { RecoveryCases } from '@/pages/manager/RecoveryCases'
import { SentimentAnalysis } from '@/pages/manager/SentimentAnalysis'
import { Settings } from '@/pages/manager/Settings'
import { VoiceIntelligence } from '@/pages/manager/VoiceIntelligence'

export const router = createBrowserRouter([
  {
    path: '/',
    element: <Navigate to="/manager/overview" replace />,
  },
  {
    path: '/manager',
    element: <ManagerLayout />,
    children: [
      { index: true, element: <Navigate to="/manager/overview" replace /> },
      { path: 'overview', element: <Overview /> },
      { path: 'analytics', element: <Analytics /> },
      { path: 'borrowers', element: <Borrowers /> },
      { path: 'cases', element: <RecoveryCases /> },
      { path: 'cases/:id', element: <CaseDetail /> },
      { path: 'agent-allocation', element: <AgentAllocation /> },
      { path: 'payments', element: <PaymentTracking /> },
      { path: 'ai-insights', element: <AIInsights /> },
      { path: 'voice-intelligence', element: <VoiceIntelligence /> },
      { path: 'sentiment', element: <SentimentAnalysis /> },
      { path: 'compliance', element: <ComplianceCenter /> },
      { path: 'audit-logs', element: <AuditLogs /> },
      { path: 'settings', element: <Settings /> },
      { path: 'help', element: <HelpSupport /> },
    ],
  },
  {
    path: '/agent',
    element: <AgentLayout />,
    children: [
      { index: true, element: <AgentComingSoon /> },
      { path: '*', element: <AgentComingSoon /> },
    ],
  },
  {
    path: '/borrower',
    element: <BorrowerLayout />,
    children: [
      { index: true, element: <BorrowerComingSoon /> },
      { path: '*', element: <BorrowerComingSoon /> },
    ],
  },
  {
    path: '*',
    element: <Navigate to="/manager/overview" replace />,
  },
])

