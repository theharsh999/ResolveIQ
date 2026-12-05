import { Activity } from 'lucide-react'
import { createBrowserRouter, Navigate } from 'react-router-dom'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { getHomeRouteForRole, useAuth } from '@/hooks/useAuth'
import { AgentLayout } from '@/layouts/AgentLayout'
import { BorrowerLayout } from '@/layouts/BorrowerLayout'
import { ManagerLayout } from '@/layouts/ManagerLayout'
import { AgentAssistant } from '@/pages/agent/AgentAssistant'
import { AgentCaseDetail } from '@/pages/agent/AgentCaseDetail'
import { AgentCases } from '@/pages/agent/AgentCases'
import { AgentOverview } from '@/pages/agent/AgentOverview'
import { AgentProfile } from '@/pages/agent/AgentProfile'
import { AgentVoice } from '@/pages/agent/AgentVoice'
import { Login } from '@/pages/auth/Login'
import { Unauthorized } from '@/pages/auth/Unauthorized'
import { BorrowerGrievances } from '@/pages/borrower/BorrowerGrievances'
import { BorrowerLoanDetail } from '@/pages/borrower/BorrowerLoanDetail'
import { BorrowerLoans } from '@/pages/borrower/BorrowerLoans'
import { BorrowerOverview } from '@/pages/borrower/BorrowerOverview'
import { BorrowerPayments } from '@/pages/borrower/BorrowerPayments'
import { BorrowerProfile } from '@/pages/borrower/BorrowerProfile'
import { AgentAllocation } from '@/pages/manager/AgentAllocation'
import { AIInsights } from '@/pages/manager/AIInsights'
import { Analytics } from '@/pages/manager/Analytics'
import { AuditLogs } from '@/pages/manager/AuditLogs'
import { BorrowerDetail } from '@/pages/manager/BorrowerDetail'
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

function RoleRedirect() {
  const { loading, isAuthenticated, user } = useAuth()
  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#f7f9fc] p-6">
        <div className="flex items-center gap-3 rounded-xl border border-[#e3e8ef] bg-white px-6 py-5 shadow-[0_2px_4px_#17203306]">
          <span className="grid size-9 animate-pulse place-items-center rounded-lg bg-[#0d9488] text-[#071e23]">
            <Activity size={20} strokeWidth={2.5} />
          </span>
          <p className="font-semibold text-[#172033]">Restoring session...</p>
        </div>
      </div>
    )
  }
  if (!isAuthenticated || !user) return <Navigate to="/login" replace />
  return <Navigate to={getHomeRouteForRole(user.role)} replace />
}

export const router = createBrowserRouter([
  {
    path: '/',
    element: <RoleRedirect />,
  },
  {
    path: '/login',
    element: <Login />,
  },
  {
    path: '/unauthorized',
    element: <Unauthorized />,
  },
  {
    path: '/manager',
    element: (
      <ProtectedRoute allowedRoles={['admin', 'manager']}>
        <ManagerLayout />
      </ProtectedRoute>
    ),
    children: [
      { index: true, element: <Navigate to="/manager/overview" replace /> },
      { path: 'overview', element: <Overview /> },
      { path: 'analytics', element: <Analytics /> },
      { path: 'borrowers', element: <Borrowers /> },
      { path: 'borrowers/:id', element: <BorrowerDetail /> },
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
    element: (
      <ProtectedRoute allowedRoles={['agent']}>
        <AgentLayout />
      </ProtectedRoute>
    ),
    children: [
      { index: true, element: <Navigate to="/agent/overview" replace /> },
      { path: 'overview', element: <AgentOverview /> },
      { path: 'cases', element: <AgentCases /> },
      { path: 'cases/:id', element: <AgentCaseDetail /> },
      { path: 'assistant', element: <AgentAssistant /> },
      { path: 'voice', element: <AgentVoice /> },
      { path: 'profile', element: <AgentProfile /> },
      { path: '*', element: <Navigate to="/agent/overview" replace /> },
    ],
  },
  {
    path: '/borrower',
    element: (
      <ProtectedRoute allowedRoles={['borrower']}>
        <BorrowerLayout />
      </ProtectedRoute>
    ),
    children: [
      { index: true, element: <Navigate to="/borrower/overview" replace /> },
      { path: 'overview', element: <BorrowerOverview /> },
      { path: 'loans', element: <BorrowerLoans /> },
      { path: 'loans/:id', element: <BorrowerLoanDetail /> },
      { path: 'payments', element: <BorrowerPayments /> },
      { path: 'grievances', element: <BorrowerGrievances /> },
      { path: 'profile', element: <BorrowerProfile /> },
      { path: '*', element: <Navigate to="/borrower/overview" replace /> },
    ],
  },
  {
    path: '*',
    element: <RoleRedirect />,
  },
])
