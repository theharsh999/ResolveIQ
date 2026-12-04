import { Outlet, useNavigate } from 'react-router-dom'
import { Activity, LogOut } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { button } from '@/utils/styles'

export function BorrowerLayout() {
  const navigate = useNavigate()
  const { user, logout } = useAuth()

  return (
    <div className="min-h-screen bg-[#f7f9fc]">
      <header className="flex min-h-[66px] items-center justify-between border-b border-[#e3e8ef] bg-white px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <span className="grid size-9 place-items-center rounded-lg bg-[#0d9488] text-[#071e23]">
            <Activity size={20} strokeWidth={2.5} />
          </span>
          <div>
            <strong className="block text-base tracking-tight">ResolveIQ Borrower Portal</strong>
            <span className="text-xs text-[#546277]">
              {user?.profile.full_name || 'Borrower'} · Self-Service Resolution
            </span>
          </div>
        </div>
        <button
          className={button}
          onClick={async () => {
            await logout()
            navigate('/login', { replace: true })
          }}
        >
          <LogOut size={16} /> Sign out
        </button>
      </header>
      <main className="mx-auto max-w-3xl p-4 sm:p-6">
        <Outlet />
      </main>
    </div>
  )
}
