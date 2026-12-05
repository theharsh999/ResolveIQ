import { useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Activity,
  Bell,
  CreditCard,
  FileText,
  Home,
  LogOut,
  Menu,
  MessageSquareWarning,
  UserCircle2,
  X,
} from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { initials } from '@/utils/format'
import { button, muted } from '@/utils/styles'

const BORROWER_NAV = [
  ['Overview', '/borrower/overview', Home],
  ['My Loans', '/borrower/loans', FileText],
  ['Payments & Promises', '/borrower/payments', CreditCard],
  ['Grievances', '/borrower/grievances', MessageSquareWarning],
  ['Alerts & Profile', '/borrower/profile', UserCircle2],
] as const

const BORROWER_TITLES: Record<string, { title: string; subtitle: string }> = {
  '/borrower/overview': {
    title: 'Repayment Summary',
    subtitle: 'View your loan balance, payment status, upcoming reminders, and self-service options.',
  },
  '/borrower/loans': {
    title: 'My Loans & Cases',
    subtitle: 'Inspect loan balances, due dates, promises, and payment history.',
  },
  '/borrower/payments': {
    title: 'Payments & Promise to Pay',
    subtitle: 'Submit a payment request, review verification status, or schedule a promise to pay.',
  },
  '/borrower/grievances': {
    title: 'Support & Grievances',
    subtitle: 'Submit a dispute or concern and track official resolution updates.',
  },
  '/borrower/profile': {
    title: 'Profile, Language & Notifications',
    subtitle: 'Update permitted contact details, choose preferred language, and view account updates.',
  },
}

export function BorrowerLayout() {
  const location = useLocation()
  const navigate = useNavigate()
  const { user, logout } = useAuth()
  const [drawerOpen, setDrawerOpen] = useState(false)

  const displayName = user?.profile.full_name || 'Borrower'
  const displayInitials = initials(displayName).slice(0, 2).toUpperCase() || 'BR'
  const isLoanDetail = location.pathname.startsWith('/borrower/loans/')
  const meta = isLoanDetail
    ? {
        title: 'Loan & Repayment Details',
        subtitle: 'Detailed repayment balance, payment history, promises, and support status.',
      }
    : BORROWER_TITLES[location.pathname] || BORROWER_TITLES['/borrower/overview']

  const goTo = (path: string) => {
    navigate(path)
    setDrawerOpen(false)
    window.scrollTo(0, 0)
  }

  const handleLogout = async () => {
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="min-h-screen bg-[#f7f9fc] pb-20 lg:pb-0">
      {drawerOpen && (
        <button
          aria-label="Close navigation"
          className="fixed inset-0 z-30 bg-slate-900/50 lg:hidden"
          onClick={() => setDrawerOpen(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[232px] flex-col bg-[#101828] text-white transition-transform lg:translate-x-0 ${
          drawerOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex min-h-[72px] items-center justify-between border-b border-[#273345] px-5">
          <button
            onClick={() => goTo('/borrower/overview')}
            className="flex items-center gap-3 text-left"
          >
            <span className="grid size-9 place-items-center rounded-lg bg-[#0d9488] text-[#071e23]">
              <Activity size={20} strokeWidth={2.6} />
            </span>
            <span>
              <strong className="block text-lg tracking-tight">
                Resolve<span className="text-[#56dbcb]">IQ</span>
              </strong>
              <span className="text-xs text-[#b8c5d7]">Self-Service Portal</span>
            </span>
          </button>
          <button
            aria-label="Close menu"
            className="grid size-9 place-items-center rounded-lg text-[#b8c5d7] lg:hidden"
            onClick={() => setDrawerOpen(false)}
          >
            <X size={18} />
          </button>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Borrower navigation">
          {BORROWER_NAV.map(([label, path, Icon]) => {
            const active =
              location.pathname === path ||
              (path === '/borrower/loans' && location.pathname.startsWith('/borrower/loans/'))
            return (
              <button
                key={path}
                onClick={() => goTo(path)}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 text-left font-medium ${
                  active
                    ? 'bg-[#1a3a45] text-[#66e3d3]'
                    : 'text-[#d0dae7] hover:bg-[#192336] hover:text-white'
                }`}
              >
                <Icon size={17} />
                <span>{label}</span>
              </button>
            )
          })}
        </nav>

        <div className="border-t border-[#273345] p-3">
          <div className="mb-2 flex items-center gap-2.5 rounded-lg bg-[#192336] px-3 py-2.5">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#0d9488] text-xs font-bold text-[#071e23]">
              {displayInitials}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{displayName}</p>
              <p className="truncate text-xs text-[#a4b4ca]">Verified Borrower</p>
            </div>
          </div>
          <button
            onClick={() => void handleLogout()}
            className="flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-[#314056] text-xs font-semibold text-[#e2e8f0] hover:bg-[#192336]"
          >
            <LogOut size={15} /> Sign out
          </button>
        </div>
      </aside>

      <div className="lg:pl-[232px]">
        <header className="sticky top-0 z-20 flex min-h-[68px] items-center justify-between gap-3 border-b border-[#e3e8ef] bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              aria-label="Open menu"
              className={`${button} px-2.5 lg:hidden`}
              onClick={() => setDrawerOpen(true)}
            >
              <Menu size={18} />
            </button>
            <div>
              <p className="text-xs font-bold uppercase tracking-[.12em] text-[#08776b]">
                Borrower Resolution
              </p>
              <h1 className="text-lg font-bold tracking-tight text-[#172033] sm:text-xl">
                {meta.title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              className={button}
              aria-label="Notifications and Profile"
              onClick={() => goTo('/borrower/profile')}
            >
              <Bell size={16} />
              <span className="hidden sm:inline">Alerts</span>
            </button>
            <button className={`${button} hidden sm:inline-flex`} onClick={() => void handleLogout()}>
              <LogOut size={15} /> Sign out
            </button>
          </div>
        </header>

        <main className="mx-auto max-w-[1280px] space-y-5 p-4 sm:p-6">
          <p className={`-mt-2 text-sm ${muted}`}>{meta.subtitle}</p>
          <Outlet />
        </main>
      </div>

      <nav
        aria-label="Mobile quick navigation"
        className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-[#e3e8ef] bg-white lg:hidden"
      >
        {BORROWER_NAV.map(([label, path, Icon]) => {
          const active =
            location.pathname === path ||
            (path === '/borrower/loans' && location.pathname.startsWith('/borrower/loans/'))
          return (
            <button
              key={path}
              onClick={() => goTo(path)}
              className={`flex flex-col items-center justify-center gap-1 py-2 text-[11px] font-semibold ${
                active ? 'text-[#08776b]' : 'text-[#546277]'
              }`}
            >
              <Icon size={17} />
              <span className="truncate">{label.split(' ')[0]}</span>
            </button>
          )
        })}
      </nav>
    </div>
  )
}
