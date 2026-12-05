import { useState } from 'react'
import { Outlet, useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  Activity,
  ArrowDownToLine,
  AudioLines,
  Bell,
  ChartNoAxesCombined,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  ClipboardList,
  CreditCard,
  FileClock,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Target,
  Users,
  X,
} from 'lucide-react'
import { ActivityList } from '@/components/common/ActivityList'
import { RangeSelect } from '@/components/common/RangeSelect'
import { ActionDialog } from '@/components/modals/ActionDialog'
import { useAuth } from '@/hooks/useAuth'
import { useRecoveryDemo } from '@/hooks/useRecoveryDemo'
import type { RecoveryCase } from '@/types/recovery'
import { initials } from '@/utils/format'
import { button, field, muted, panel, primary } from '@/utils/styles'

const navGroups = [
  [
    'OVERVIEW',
    [
      ['Dashboard', '/manager/overview', LayoutDashboard],
      ['Analytics', '/manager/analytics', ChartNoAxesCombined],
    ],
  ],
  [
    'RECOVERY OPERATIONS',
    [
      ['Borrowers', '/manager/borrowers', Users],
      ['Recovery Cases', '/manager/cases', ClipboardList],
      ['Agent Allocation', '/manager/agent-allocation', Target],
      ['Payment Tracking', '/manager/payments', CreditCard],
    ],
  ],
  [
    'INTELLIGENCE',
    [
      ['AI Insights', '/manager/ai-insights', Sparkles],
      ['Voice Intelligence', '/manager/voice-intelligence', AudioLines],
      ['Sentiment Analysis', '/manager/sentiment', Activity],
    ],
  ],
  [
    'GOVERNANCE',
    [
      ['Compliance Center', '/manager/compliance', ShieldCheck],
      ['Audit Logs', '/manager/audit-logs', FileClock],
    ],
  ],
] as const

const routeMeta: Record<string, { label: string; title?: string; subtitle?: string }> = {
  '/manager/overview': {
    label: 'Dashboard',
    title: 'Recovery Overview',
    subtitle: 'Monitor recovery performance, borrower risk and team activity.',
  },
  '/manager/analytics': {
    label: 'Analytics',
    subtitle: 'Track recovery performance and portfolio risk over time.',
  },
  '/manager/borrowers': {
    label: 'Borrowers',
    subtitle: 'Explore borrower profiles and manage recovery priorities.',
  },
  '/manager/cases': { label: 'Recovery Cases' },
  '/manager/agent-allocation': {
    label: 'Agent Allocation',
    title: 'Agent Workspace',
    subtitle: 'Manage assigned cases and coordinate borrower follow-ups.',
  },
  '/manager/payments': { label: 'Payment Tracking' },
  '/manager/ai-insights': { label: 'AI Insights' },
  '/manager/voice-intelligence': {
    label: 'Voice Intelligence',
    subtitle: 'Review voice notes and distinguish borrower statements from AI suggestions.',
  },
  '/manager/sentiment': { label: 'Sentiment Analysis' },
  '/manager/compliance': {
    label: 'Compliance Center',
    subtitle: 'Monitor recovery conduct, review alerts and maintain accountability.',
  },
  '/manager/audit-logs': { label: 'Audit Logs' },
  '/manager/settings': { label: 'Settings' },
  '/manager/help': { label: 'Help & Support' },
}

export function ManagerLayout() {
  const location = useLocation()
  const navigate = useNavigate()
  const { id } = useParams<{ id: string }>()

  const {
    range,
    setRange,
    notice,
    setNotice,
    unread,
    setUnread,
    rows,
    openAction,
    exportReport,
  } = useRecoveryDemo()
  const { user, logout } = useAuth()

  const displayName = user?.profile.full_name || 'Manager'
  const displayRole = user?.role === 'admin' ? 'Organization Admin' : 'Recovery Manager'
  const displayInitials = initials(displayName).slice(0, 2).toUpperCase() || 'IQ'

  const [side, setSide] = useState(false)
  const [menu, setMenu] = useState('')
  const [search, setSearch] = useState('')

  const selected: RecoveryCase | undefined = undefined
  const isCaseRoute = location.pathname.startsWith('/manager/cases/') && Boolean(id)
  const isBorrowerDetailRoute = location.pathname.startsWith('/manager/borrowers/') && Boolean(id)
  const currentMeta = routeMeta[location.pathname]
  const viewLabel = isCaseRoute
    ? 'Recovery Cases'
    : isBorrowerDetailRoute
      ? 'Borrowers'
      : currentMeta?.label || 'Dashboard'
  const isDashboard = location.pathname === '/manager/overview' && !isCaseRoute

  const title = isCaseRoute
    ? 'Case Details'
    : isBorrowerDetailRoute
      ? 'Borrower Profile'
      : currentMeta?.title || currentMeta?.label || 'ResolveIQ'
  const subtitle = isCaseRoute
    ? 'Review recovery balances, timeline interactions, promises, payments, and workflow actions.'
    : isBorrowerDetailRoute
      ? 'Review borrower contact information, linked cases, payments, promises, and history.'
      : currentMeta?.subtitle || 'ResolveIQ · Smarter Recovery. Fairer Resolution.'

  const goTo = (path: string) => {
    navigate(path)
    setSide(false)
    setMenu('')
    setSearch('')
    window.scrollTo(0, 0)
  }

  const openCase = (c: RecoveryCase) => {
    navigate(`/manager/cases/${c.id}`)
    setSide(false)
    setMenu('')
    setSearch('')
    window.scrollTo(0, 0)
  }

  const searchMatches = search
    ? rows.filter((c) => `${c.name} ${c.id}`.toLowerCase().includes(search.toLowerCase()))
    : []

  return (
    <div className="min-h-screen">
      {side && (
        <button
          aria-label="Close navigation"
          className="fixed inset-0 z-30 bg-slate-900/50 lg:hidden"
          onClick={() => setSide(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[224px] flex-col bg-[#101828] text-white ${
          side ? 'translate-x-0' : '-translate-x-full'
        } lg:translate-x-0`}
      >
        <button
          onClick={() => goTo('/manager/overview')}
          className="flex min-h-[76px] items-center gap-3 border-b border-[#273345] px-5 text-left"
        >
          <span className="grid size-9 place-items-center rounded-lg bg-[#0d9488] text-[#071e23]">
            <Activity size={22} strokeWidth={2.7} />
          </span>
          <span>
            <strong className="block text-xl tracking-tight">
              Resolve<span className="text-[#56dbcb]">IQ</span>
            </strong>
            <span className="text-xs text-[#b8c5d7]">Recovery intelligence</span>
          </span>
        </button>

        <nav className="flex-1 overflow-y-auto px-3 py-3" aria-label="Main navigation">
          {navGroups.map(([label, links]) => (
            <div key={label} className="mb-3">
              <p className="px-3 py-1.5 text-xs font-semibold tracking-[.09em] text-[#a4b4ca]">
                {label}
              </p>
              {links.map(([name, path, Icon]) => {
                const active =
                  location.pathname === path ||
                  (path === '/manager/cases' && isCaseRoute) ||
                  (path === '/manager/borrowers' && isBorrowerDetailRoute)
                return (
                  <button
                    key={name}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => goTo(path)}
                    className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left font-medium ${
                      active
                        ? 'bg-[#173c42] text-[#77ede0]'
                        : 'text-[#d1daea] hover:bg-[#202c3e]'
                    }`}
                  >
                    <Icon size={17} />
                    {name}
                    {active && <i className="ml-auto size-1.5 rounded-full bg-[#53d5c6]" />}
                  </button>
                )
              })}
            </div>
          ))}
        </nav>

        <div className="border-t border-[#273345] px-3 py-2">
          {[
            ['Settings', '/manager/settings', Settings],
            ['Help & Support', '/manager/help', CircleHelp],
          ].map(([name, path, Icon]) => {
            const ItemIcon = Icon as typeof Settings
            return (
              <button
                key={String(name)}
                onClick={() => goTo(String(path))}
                className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-[#d1daea] hover:bg-[#202c3e]"
              >
                <ItemIcon size={17} />
                {String(name)}
              </button>
            )
          })}
          <button
            onClick={() => goTo('/manager/settings')}
            className="mt-1 flex min-h-12 w-full items-center gap-2 border-t border-[#273345] px-2 pt-2 text-left"
          >
            <span className="grid size-8 place-items-center rounded-full bg-[#24464e] text-xs font-bold text-[#a4f0e7]">
              {displayInitials}
            </span>
            <span className="font-semibold">
              {displayName}
              <span className="block font-normal text-[#b8c5d7]">{displayRole}</span>
            </span>
          </button>
        </div>
      </aside>

      <div className="min-w-0 lg:ml-[224px]">
        <header className="sticky top-0 z-20 flex min-h-[66px] flex-wrap items-center gap-2 border-b border-[#e3e8ef] bg-white px-4 py-2 sm:gap-3 sm:px-6">
          <button
            aria-label="Open navigation"
            className={`${button} lg:hidden`}
            onClick={() => setSide(true)}
          >
            <Menu size={18} />
          </button>

          <div className="mr-auto flex items-center gap-2 font-semibold">
            <span className={`hidden sm:inline ${muted}`}>Workspace</span>
            <ChevronRight className={`hidden sm:inline ${muted}`} size={14} />
            {viewLabel}
          </div>

          <div className="relative order-last w-full sm:order-none sm:w-auto">
            <label className={`${field} flex items-center gap-2 bg-[#f8fafc]`}>
              <Search size={16} />
              <input
                aria-label="Global search"
                className="w-full sm:w-[165px] xl:w-[198px]"
                placeholder="Search borrowers, cases..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setMenu('search')
                }}
                onFocus={() => search && setMenu('search')}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setMenu('')
                }}
              />
            </label>
            {menu === 'search' && search && (
              <div className={`${panel} absolute right-0 top-full mt-2 w-full min-w-[220px] p-2`}>
                {searchMatches.length ? (
                  searchMatches.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => openCase(c)}
                      className="block min-h-11 w-full rounded px-2 text-left hover:bg-slate-50"
                    >
                      {c.name} <span className={muted}>{c.id}</span>
                    </button>
                  ))
                ) : (
                  <p className="p-2">No matching borrowers or cases.</p>
                )}
              </div>
            )}
          </div>

          <div className="hidden xl:block">
            <RangeSelect value={range} onChange={setRange} />
          </div>

          <div className="relative">
            <button
              className={`${button} relative px-3`}
              aria-label="Notifications"
              aria-expanded={menu === 'notifications'}
              onClick={() => {
                setMenu(menu === 'notifications' ? '' : 'notifications')
                setUnread(false)
              }}
            >
              <Bell size={18} />
              {unread && (
                <i className="absolute right-2.5 top-2.5 size-2 rounded-full border border-white bg-[#d64f63]" />
              )}
            </button>
            {menu === 'notifications' && (
              <div className="absolute right-0 top-full mt-2 w-[min(78vw,330px)]">
                <ActivityList title="Notifications" />
              </div>
            )}
          </div>

          <div className="relative">
            <button
              className="flex min-h-11 items-center gap-2 rounded-lg px-1 text-left"
              aria-label={`${displayName} profile`}
              aria-expanded={menu === 'profile'}
              onClick={() => setMenu(menu === 'profile' ? '' : 'profile')}
            >
              <span className="grid size-9 place-items-center rounded-full bg-[#e4f4ef] text-xs font-bold text-[#08776b]">
                {displayInitials}
              </span>
              <span className="hidden font-semibold md:block">
                {displayName}
                <span className={`block font-normal ${muted}`}>{displayRole}</span>
              </span>
              <ChevronDown size={14} className="hidden md:block" />
            </button>
            {menu === 'profile' && (
              <div className={`${panel} absolute right-0 top-full mt-2 w-44 p-2`}>
                {[
                  ['Settings', '/manager/settings'],
                  ['Help & Support', '/manager/help'],
                ].map(([label, path]) => (
                  <button
                    key={label}
                    className="block min-h-11 w-full rounded px-2 text-left hover:bg-slate-50"
                    onClick={() => goTo(path)}
                  >
                    {label}
                  </button>
                ))}
                <button
                  className="mt-1 flex min-h-11 w-full items-center gap-2 border-t border-[#edf0f4] px-2 pt-1 text-left font-medium text-[#a32840] hover:bg-slate-50"
                  onClick={async () => {
                    setMenu('')
                    await logout()
                    navigate('/login', { replace: true })
                  }}
                >
                  <LogOut size={15} /> Sign out
                </button>
              </div>
            )}
          </div>
        </header>

        <main className="mx-auto max-w-[1680px] space-y-5 p-4 sm:p-6">
          {isCaseRoute && (
            <button className={button} onClick={() => goTo('/manager/cases')}>
              <ChevronLeft size={16} /> Back to Recovery Cases
            </button>
          )}
          {isBorrowerDetailRoute && (
            <button className={button} onClick={() => goTo('/manager/borrowers')}>
              <ChevronLeft size={16} /> Back to Borrowers
            </button>
          )}

          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="mb-2 flex items-center gap-2">
                <span className="size-2 rounded-full bg-[#0d9488]" />
                <span className="text-xs font-bold uppercase tracking-[.12em] text-[#08776b]">
                  {isCaseRoute
                    ? 'Borrower case'
                    : isBorrowerDetailRoute
                      ? 'Borrower profile'
                      : isDashboard ||
                          location.pathname === '/manager/borrowers' ||
                          location.pathname === '/manager/cases'
                        ? 'Live workspace'
                        : 'Demo workspace'}
                </span>
              </div>
              <h1 className="text-[27px] leading-tight font-bold tracking-[-.035em] sm:text-[30px]">
                {title}
              </h1>
              <p className={`mt-1.5 ${muted}`}>{subtitle}</p>
            </div>

            {isDashboard && (
              <div className="flex flex-wrap gap-2">
                <RangeSelect value={range} onChange={setRange} />
                <button className={primary} onClick={exportReport}>
                  <ArrowDownToLine size={17} /> Export Report
                </button>
              </div>
            )}

            {selected && (
              <button className={primary} onClick={() => openAction(selected, 'Add Follow-up')}>
                <Plus size={17} /> Add Follow-up
              </button>
            )}
          </div>

          {notice && (
            <div
              role="status"
              className="flex items-center justify-between rounded-lg border border-[#a8d8ca] bg-[#eaf6f3] px-4 font-semibold text-[#08685e]"
            >
              {notice}
              <button
                aria-label="Dismiss message"
                className="grid size-11 place-items-center"
                onClick={() => setNotice('')}
              >
                <X size={16} />
              </button>
            </div>
          )}

          <Outlet />
        </main>
      </div>

      <ActionDialog />
    </div>
  )
}
