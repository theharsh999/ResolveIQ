import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import type { Session } from '@supabase/supabase-js'
import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import { api, setApiTokenProvider } from '@/services/api'
import type { AuthMeData, UserRole } from '@/types/api'

interface AuthContextValue {
  session: Session | null
  user: AuthMeData | null
  loading: boolean
  authError: string | null
  isConfigured: boolean
  isAuthenticated: boolean
  login: (email: string, password: string) => Promise<AuthMeData>
  logout: () => Promise<void>
  clearAuthError: () => void
  refreshProfile: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function getHomeRouteForRole(role: UserRole): string {
  if (role === 'admin' || role === 'manager') return '/manager/overview'
  if (role === 'agent') return '/agent'
  return '/borrower'
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [user, setUser] = useState<AuthMeData | null>(null)
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured)
  const [authError, setAuthError] = useState<string | null>(null)
  const activeProfileFetch = useRef<Promise<{ data: AuthMeData | null; error: string | null }> | null>(null)
  const activeRefreshRef = useRef<Promise<string | null> | null>(null)
  const currentUserIdRef = useRef<string | null>(null)

  const syncTokenProvider = useCallback(() => {
    setApiTokenProvider(async () => {
      if (!supabase) return null
      const {
        data: { session: current },
      } = await supabase.auth.getSession()

      if (!current) return null

      const expiresAtMs = (current.expires_at ?? 0) * 1000
      if (expiresAtMs && expiresAtMs - Date.now() <= 30_000) {
        if (!activeRefreshRef.current) {
          activeRefreshRef.current = (async () => {
            try {
              const { data: refreshed, error } = await supabase!.auth.refreshSession()
              if (error || !refreshed.session) return null
              setSession(refreshed.session)
              return refreshed.session.access_token
            } finally {
              activeRefreshRef.current = null
            }
          })()
        }
        return activeRefreshRef.current
      }

      return current.access_token
    })
  }, [])

  const fetchTrustedProfile = useCallback(async (): Promise<{
    data: AuthMeData | null
    error: string | null
  }> => {
    if (activeProfileFetch.current) {
      return activeProfileFetch.current
    }

    const promise = (async () => {
      try {
        const response = await api.auth.me()
        setUser(response.data)
        currentUserIdRef.current = response.data.userId
        setAuthError(null)
        return { data: response.data, error: null }
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Unable to verify user profile with backend'
        setAuthError(message)
        setUser(null)
        currentUserIdRef.current = null
        // Clear broken or expired session so unlinked/expired accounts cannot linger
        if (supabase) {
          await supabase.auth.signOut().catch(() => {})
        }
        setSession(null)
        return { data: null, error: message }
      } finally {
        activeProfileFetch.current = null
      }
    })()

    activeProfileFetch.current = promise
    return promise
  }, [])

  useEffect(() => {
    syncTokenProvider()

    const client = supabase
    if (!client) {
      setLoading(false)
      return () => {
        setApiTokenProvider(null)
      }
    }

    let mounted = true

    const initialize = async () => {
      try {
        const {
          data: { session: initialSession },
          error,
        } = await client.auth.getSession()

        if (!mounted) return

        if (error) {
          setAuthError(error.message)
          setSession(null)
          setUser(null)
          return
        }

        setSession(initialSession)
        if (initialSession) {
          await fetchTrustedProfile()
        } else {
          setUser(null)
          currentUserIdRef.current = null
        }
      } finally {
        if (mounted) setLoading(false)
      }
    }

    void initialize()

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange(async (event, nextSession) => {
      if (!mounted) return

      setSession(nextSession)

      if (event === 'SIGNED_OUT' || !nextSession) {
        setUser(null)
        currentUserIdRef.current = null
        setLoading(false)
        return
      }

      if (
        event === 'SIGNED_IN' ||
        event === 'USER_UPDATED' ||
        (event === 'TOKEN_REFRESHED' && currentUserIdRef.current !== nextSession.user.id)
      ) {
        if (currentUserIdRef.current !== nextSession.user.id) {
          setLoading(true)
          await fetchTrustedProfile()
          if (mounted) setLoading(false)
        }
      }
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
      setApiTokenProvider(null)
    }
  }, [fetchTrustedProfile, syncTokenProvider])

  const login = useCallback(
    async (email: string, password: string): Promise<AuthMeData> => {
      if (!supabase) {
        throw new Error(
          'Supabase authentication is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.',
        )
      }

      setAuthError(null)
      const { data, error } = await supabase.auth.signInWithPassword({ email, password })

      if (error || !data.session) {
        const message = error?.message || 'Invalid email or password'
        setAuthError(message)
        throw new Error(message)
      }

      setSession(data.session)
      const result = await fetchTrustedProfile()
      if (!result.data) {
        throw new Error(
          result.error ||
            'Signed in to Auth, but backend profile verification failed. Ensure your profile is active and linked.',
        )
      }
      return result.data
    },
    [fetchTrustedProfile],
  )

  const logout = useCallback(async () => {
    try {
      if (session) {
        await api.auth.logout().catch(() => {})
      }
    } finally {
      if (supabase) {
        await supabase.auth.signOut().catch(() => {})
      }
      setSession(null)
      setUser(null)
      currentUserIdRef.current = null
      setAuthError(null)
    }
  }, [session])

  const clearAuthError = useCallback(() => setAuthError(null), [])

  const refreshProfile = useCallback(async () => {
    if (!session) return
    setLoading(true)
    await fetchTrustedProfile()
    setLoading(false)
  }, [fetchTrustedProfile, session])

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        loading,
        authError,
        isConfigured: isSupabaseConfigured,
        isAuthenticated: Boolean(session && user),
        login,
        logout,
        clearAuthError,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return ctx
}
