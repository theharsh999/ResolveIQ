import { Link, Outlet } from 'react-router-dom'
import { Activity, ArrowLeft } from 'lucide-react'
import { button } from '@/utils/styles'

export function BorrowerLayout() {
  return (
    <div className="min-h-screen bg-[#f7f9fc]">
      <header className="flex min-h-[66px] items-center justify-between border-b border-[#e3e8ef] bg-white px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <span className="grid size-9 place-items-center rounded-lg bg-[#0d9488] text-[#071e23]">
            <Activity size={20} strokeWidth={2.5} />
          </span>
          <div>
            <strong className="block text-base tracking-tight">ResolveIQ Borrower Portal</strong>
            <span className="text-xs text-[#546277]">Self-Service Resolution (Preview)</span>
          </div>
        </div>
        <Link to="/manager/overview" className={button}>
          <ArrowLeft size={16} /> Manager Dashboard
        </Link>
      </header>
      <main className="mx-auto max-w-3xl p-4 sm:p-6">
        <Outlet />
      </main>
    </div>
  )
}

