import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Activity, AlertCircle, Lock, Mail } from 'lucide-react'
import { getHomeRouteForRole, useAuth } from '@/hooks/useAuth'
import { field, muted, panel, primary } from '@/utils/styles'

function resolvePostLoginPath(state: unknown, fallbackRole: Parameters<typeof getHomeRouteForRole>[0]) {
  const from = (state as { from?: { pathname?: string; search?: string; hash?: string } } | null)?.from
  if (from?.pathname && from.pathname !== '/login' && from.pathname !== '/unauthorized') {
    return `${from.pathname}${from.search || ''}${from.hash || ''}`
  }
  return getHomeRouteForRole(fallbackRole)
}

export function Login() {
  const navigate = useNavigate()
  const location = useLocation()
  const { isAuthenticated, user, loading, isConfigured, authError, clearAuthError, login } =
    useAuth()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  if (!loading && isAuthenticated && user) {
    return <Navigate to={resolvePostLoginPath(location.state, user.role)} replace />
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setFormError(null)
    clearAuthError()
    setSubmitting(true)
    try {
      const profile = await login(email.trim(), password)
      navigate(resolvePostLoginPath(location.state, profile.role), { replace: true })
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to sign in')
    } finally {
      setSubmitting(false)
    }
  }

  const errorMessage = formError || authError

  return (
    <div className="grid min-h-screen place-items-center bg-[#f7f9fc] p-4">
      <div className="w-full max-w-[420px] space-y-5">
        <div className="flex items-center justify-center gap-3">
          <span className="grid size-10 place-items-center rounded-lg bg-[#0d9488] text-[#071e23]">
            <Activity size={24} strokeWidth={2.7} />
          </span>
          <div>
            <strong className="block text-2xl tracking-tight text-[#101828]">
              Resolve<span className="text-[#087c71]">IQ</span>
            </strong>
            <span className={`text-xs ${muted}`}>Smarter Recovery. Fairer Resolution.</span>
          </div>
        </div>

        <section className={`${panel} p-6`}>
          <div className="mb-5">
            <div className="mb-2 flex items-center gap-2">
              <span className="size-2 rounded-full bg-[#0d9488]" />
              <span className="text-xs font-bold uppercase tracking-[.12em] text-[#08776b]">
                Secure workspace sign in
              </span>
            </div>
            <h1 className="text-xl font-bold tracking-tight text-[#172033]">
              Sign in to your portal
            </h1>
            <p className={`mt-1 text-sm ${muted}`}>
              Role-based access is verified by the ResolveIQ backend via Supabase Auth.
            </p>
          </div>

          {!isConfigured && (
            <div
              role="alert"
              className="mb-4 rounded-lg border border-[#f5d08a] bg-[#fff8eb] p-3 text-xs text-[#86500a]"
            >
              <p className="font-semibold">Supabase client environment variables missing</p>
              <p className="mt-1">
                Configure <code>VITE_SUPABASE_URL</code> and{' '}
                <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> in your root <code>.env</code> file to
                enable login.
              </p>
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2 rounded-lg border border-[#f3c2c9] bg-[#fce9ea] p-3 text-sm text-[#a32840]"
            >
              <AlertCircle size={17} className="mt-0.5 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form className="space-y-4" onSubmit={handleSubmit}>
            <label className="grid gap-1.5 font-semibold text-[#344054]">
              Email address
              <span className={`${field} flex items-center gap-2`}>
                <Mail size={16} className={muted} />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  className="w-full bg-transparent font-normal"
                  placeholder="name@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={submitting || !isConfigured}
                />
              </span>
            </label>

            <label className="grid gap-1.5 font-semibold text-[#344054]">
              Password
              <span className={`${field} flex items-center gap-2`}>
                <Lock size={16} className={muted} />
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  className="w-full bg-transparent font-normal"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={submitting || !isConfigured}
                />
              </span>
            </label>

            <button
              type="submit"
              className={`${primary} w-full disabled:cursor-not-allowed disabled:opacity-60`}
              disabled={submitting || !isConfigured}
            >
              {submitting ? 'Signing in...' : 'Sign in'}
            </button>
          </form>
        </section>
      </div>
    </div>
  )
}

