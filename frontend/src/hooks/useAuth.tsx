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
import {
  createAuthLifecycleController,
  type AuthStateSnapshot,
  type LogoutResult,
  type MinimalSession,
} from '@/hooks/authLifecycle'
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
  logout: () => Promise<LogoutResult>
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
  const [snapshot, setSnapshot] = useState<AuthStateSnapshot>({
    session: null,
    user: null,
    loading: isSupabaseConfigured,
    authError: null,
  })
  const controllerRef = useRef<ReturnType<typeof createAuthLifecycleController> | null>(null)

  useEffect(() => {
    const client = supabase
    if (!client) {
      setSnapshot({ session: null, user: null, loading: false, authError: null })
      setApiTokenProvider(null)
      return
    }

    const controller = createAuthLifecycleController({
      getSession: () => client.auth.getSession(),
      refreshSession: () => client.auth.refreshSession(),
      signOutLocal: () => client.auth.signOut(),
      fetchMe: async (accessToken) => {
        const res = await api.auth.me(accessToken)
        return res.data
      },
      apiLogout: async (accessToken) => {
        const res = await api.auth.logout(accessToken)
        return res.data
      },
      onStateChange: (next) => setSnapshot(next),
    })

    controllerRef.current = controller
    setApiTokenProvider(controller.getToken)

    void controller.initialize()

    // Strictly synchronous callback: never awaits Supabase Auth or API calls inside onAuthStateChange
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((event, nextSession) => {
      controller.handleAuthStateChange(event, nextSession)
    })

    return () => {
      subscription.unsubscribe()
      controller.destroy()
      controllerRef.current = null
      setApiTokenProvider(null)
    }
  }, [])

  const login = useCallback(async (email: string, password: string): Promise<AuthMeData> => {
    const client = supabase
    const controller = controllerRef.current
    if (!client || !controller) {
      throw new Error(
        'Supabase authentication is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.',
      )
    }

    setSnapshot((prev) => ({ ...prev, authError: null }))
    const { data, error } = await client.auth.signInWithPassword({ email, password })

    if (error || !data.session) {
      const message = error?.message || 'Invalid email or password'
      setSnapshot((prev) => ({ ...prev, authError: message }))
      throw new Error(message)
    }

    const result = await controller.completeSignIn(data.session)
    if (!result.data) {
      throw new Error(
        result.error ||
          'Signed in to Auth, but backend profile verification failed. Ensure your profile is active and linked.',
      )
    }
    return result.data
  }, [])

  const logout = useCallback(async (): Promise<LogoutResult> => {
    const controller = controllerRef.current
    if (!controller) {
      setSnapshot({ session: null, user: null, loading: false, authError: null })
      return {
        localStateCleared: true,
        supabaseSignOutSuccess: true,
        remoteRevoked: false,
        warning: null,
      }
    }
    return controller.logout()
  }, [])

  const clearAuthError = useCallback(() => {
    setSnapshot((prev) => ({ ...prev, authError: null }))
  }, [])

  const refreshProfile = useCallback(async () => {
    const controller = controllerRef.current
    const currentSession = controller?.getState().session as MinimalSession | null
    if (!controller || !currentSession) return
    setSnapshot((prev) => ({ ...prev, loading: true }))
    await controller.verifySessionProfile(currentSession)
  }, [])

  return (
    <AuthContext.Provider
      value={{
        session: snapshot.session as Session | null,
        user: snapshot.user,
        loading: snapshot.loading,
        authError: snapshot.authError,
        isConfigured: isSupabaseConfigured,
        isAuthenticated: Boolean(snapshot.session && snapshot.user),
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
