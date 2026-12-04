import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { Activity } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import type { UserRole } from '@/types/api'
import { muted, panel } from '@/utils/styles'

export function ProtectedRoute({
  allowedRoles,
  children,
}: {
  allowedRoles?: UserRole[]
  children: ReactNode
}) {
  const location = useLocation()
  const { loading, isAuthenticated, user } = useAuth()

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#f7f9fc] p-6">
        <div className={`${panel} flex items-center gap-3 px-6 py-5`}>
          <span className="grid size-9 animate-pulse place-items-center rounded-lg bg-[#0d9488] text-[#071e23]">
            <Activity size={20} strokeWidth={2.5} />
          </span>
          <div>
            <p className="font-semibold">Verifying session...</p>
            <p className={`text-xs ${muted}`}>Loading trusted profile and permissions</p>
          </div>
        </div>
      </div>
    )
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/unauthorized" replace />
  }

  return <>{children}</>
}

