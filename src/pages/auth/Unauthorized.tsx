import { useNavigate } from 'react-router-dom'
import { ShieldAlert } from 'lucide-react'
import { getHomeRouteForRole, useAuth } from '@/hooks/useAuth'
import { button, muted, panel, primary } from '@/utils/styles'

export function Unauthorized() {
  const navigate = useNavigate()
  const { user, logout } = useAuth()

  return (
    <div className="grid min-h-screen place-items-center bg-[#f7f9fc] p-4">
      <section className={`${panel} w-full max-w-[440px] space-y-4 p-6 text-center`}>
        <div className="mx-auto grid size-12 place-items-center rounded-xl bg-[#fce9ea] text-[#a32840]">
          <ShieldAlert size={24} />
        </div>
        <h1 className="text-xl font-bold text-[#172033]">Access restricted</h1>
        <p className={muted}>
          Your current role ({user?.role || 'unauthenticated'}) does not have permission to view
          this portal section.
        </p>
        <div className="flex flex-wrap justify-center gap-2 pt-2">
          {user && (
            <button
              className={primary}
              onClick={() => navigate(getHomeRouteForRole(user.role), { replace: true })}
            >
              Go to my portal
            </button>
          )}
          <button
            className={button}
            onClick={async () => {
              await logout()
              navigate('/login', { replace: true })
            }}
          >
            Sign out
          </button>
        </div>
      </section>
    </div>
  )
}

