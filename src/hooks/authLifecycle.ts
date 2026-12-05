import type { AuthMeData } from '../types/api.ts'

export interface MinimalSession {
  access_token: string
  expires_at?: number
  user: {
    id: string
  }
}

export interface AuthStateSnapshot {
  session: MinimalSession | null
  user: AuthMeData | null
  loading: boolean
  authError: string | null
}

export interface LogoutResult {
  localStateCleared: boolean
  supabaseSignOutSuccess: boolean
  remoteRevoked: boolean
  warning: string | null
}

export interface AuthLifecycleDeps {
  getSession: () => Promise<{ data: { session: MinimalSession | null }; error: { message: string } | null }>
  refreshSession: () => Promise<{ data: { session: MinimalSession | null }; error: { message: string } | null }>
  signOutLocal: () => Promise<{ error: { message: string } | null }>
  fetchMe: (accessToken?: string) => Promise<AuthMeData>
  apiLogout: (accessToken?: string) => Promise<{
    localCleared: boolean
    remoteRevoked: boolean
    warning: string | null
  }>
  onStateChange: (next: AuthStateSnapshot) => void
  scheduleTask?: (fn: () => void) => void
}

/**
 * Pure, deadlock-free Supabase Auth lifecycle coordinator.
 * - Never calls Supabase Auth methods or backend APIs inside onAuthStateChange.
 * - Guards async profile verification with monotonic epoch + mounted checks.
 * - Deduplicates concurrent token refreshes.
 * - Clears local state immediately on logout and reports remote/storage sign-out errors honestly.
 */
export function createAuthLifecycleController(deps: AuthLifecycleDeps) {
  let state: AuthStateSnapshot = {
    session: null,
    user: null,
    loading: true,
    authError: null,
  }
  let epoch = 0
  let destroyed = false
  let verifiedUserId: string | null = null
  let inFlightRefresh: Promise<string | null> | null = null
  let inFlightVerify: { key: string; promise: Promise<{ data: AuthMeData | null; error: string | null }> } | null = null

  const schedule = deps.scheduleTask ?? ((fn: () => void) => {
    setTimeout(fn, 0)
  })

  const emit = (patch: Partial<AuthStateSnapshot>) => {
    if (destroyed) return
    state = { ...state, ...patch }
    deps.onStateChange(state)
  }

  const getToken = async (): Promise<string | null> => {
    const { data, error } = await deps.getSession()
    if (error || !data.session) return null

    const current = data.session
    const expiresAtMs = (current.expires_at ?? 0) * 1000
    if (expiresAtMs && expiresAtMs - Date.now() <= 30_000) {
      if (!inFlightRefresh) {
        inFlightRefresh = (async () => {
          try {
            const { data: refreshed, error: refreshErr } = await deps.refreshSession()
            if (refreshErr || !refreshed.session) return null
            if (!destroyed) {
              emit({ session: refreshed.session })
            }
            return refreshed.session.access_token
          } finally {
            inFlightRefresh = null
          }
        })()
      }
      return inFlightRefresh
    }

    return current.access_token
  }

  const verifySessionProfile = async (
    targetSession: MinimalSession,
    expectedEpoch = epoch,
  ): Promise<{ data: AuthMeData | null; error: string | null }> => {
    const key = `${expectedEpoch}:${targetSession.user.id}`
    if (inFlightVerify && inFlightVerify.key === key) {
      return inFlightVerify.promise
    }

    const promise = (async () => {
      try {
        const profile = await deps.fetchMe(targetSession.access_token)
        if (destroyed || epoch !== expectedEpoch || state.session?.user.id !== targetSession.user.id) {
          return { data: null, error: null }
        }
        verifiedUserId = profile.userId
        emit({ user: profile, loading: false, authError: null })
        return { data: profile, error: null }
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Unable to verify user profile with backend'

        if (destroyed || epoch !== expectedEpoch) {
          return { data: null, error: message }
        }

        verifiedUserId = null
        emit({ session: null, user: null, loading: false, authError: message })

        // Perform signOut outside onAuthStateChange so GoTrue locks never deadlock
        const { error: signOutErr } = await deps.signOutLocal().catch((e) => ({
          error: { message: e instanceof Error ? e.message : 'Sign-out failed' },
        }))
        if (signOutErr && !destroyed && epoch === expectedEpoch) {
          emit({
            authError: `${message} (Additionally, clearing browser session failed: ${signOutErr.message})`,
          })
        }
        return { data: null, error: message }
      } finally {
        if (inFlightVerify?.key === key) {
          inFlightVerify = null
        }
      }
    })()

    inFlightVerify = { key, promise }
    return promise
  }

  /**
   * Synchronous handler for supabase.auth.onAuthStateChange.
   * Updates immediate session state and schedules async profile verification outside the callback.
   */
  const handleAuthStateChange = (event: string, nextSession: MinimalSession | null) => {
    if (destroyed) return

    if (event === 'SIGNED_OUT' || !nextSession) {
      epoch += 1
      verifiedUserId = null
      inFlightVerify = null
      emit({ session: null, user: null, loading: false })
      return
    }

    const userChanged = verifiedUserId !== nextSession.user.id || state.session?.user.id !== nextSession.user.id
    if (userChanged) {
      epoch += 1
      verifiedUserId = null
      const scheduledEpoch = epoch
      emit({ session: nextSession, user: null, loading: true })
      schedule(() => {
        if (destroyed || epoch !== scheduledEpoch || verifiedUserId === nextSession.user.id) return
        void verifySessionProfile(nextSession, scheduledEpoch)
      })
      return
    }

    // Same verified user (e.g. TOKEN_REFRESHED): update session token without wiping UI
    emit({ session: nextSession })
    if (event === 'USER_UPDATED') {
      const scheduledEpoch = epoch
      schedule(() => {
        if (destroyed || epoch !== scheduledEpoch) return
        void verifySessionProfile(nextSession, scheduledEpoch)
      })
    }
  }

  const initialize = async () => {
    const startEpoch = epoch
    const { data, error } = await deps.getSession()
    if (destroyed || epoch !== startEpoch) return

    if (error) {
      verifiedUserId = null
      emit({ session: null, user: null, loading: false, authError: error.message })
      return
    }

    const initialSession = data.session
    if (!initialSession) {
      verifiedUserId = null
      emit({ session: null, user: null, loading: false })
      return
    }

    emit({ session: initialSession, loading: true })
    await verifySessionProfile(initialSession, startEpoch)
  }

  const completeSignIn = async (
    signedInSession: MinimalSession,
  ): Promise<{ data: AuthMeData | null; error: string | null }> => {
    if (destroyed) return { data: null, error: 'Auth lifecycle destroyed' }
    if (state.session?.user.id !== signedInSession.user.id) {
      epoch += 1
      verifiedUserId = null
      emit({ session: signedInSession, user: null, loading: true, authError: null })
    } else if (state.session.access_token !== signedInSession.access_token) {
      emit({ session: signedInSession, authError: null })
    }
    return verifySessionProfile(signedInSession, epoch)
  }

  const logout = async (): Promise<LogoutResult> => {
    const tokenSnapshot = state.session?.access_token
    // Immediately invalidate any in-flight profile checks and clear authenticated UI state
    epoch += 1
    verifiedUserId = null
    inFlightVerify = null
    emit({ session: null, user: null, loading: false, authError: null })

    let remoteRevoked = false
    let backendWarning: string | null = null
    if (tokenSnapshot) {
      try {
        const res = await deps.apiLogout(tokenSnapshot)
        remoteRevoked = res.remoteRevoked
        backendWarning = res.warning
      } catch (err) {
        backendWarning =
          err instanceof Error
            ? `Signed out locally, but remote logout request failed: ${err.message}`
            : 'Signed out locally, but remote logout request failed.'
      }
    }

    let supabaseSignOutSuccess = true
    let signOutErrMessage: string | null = null
    try {
      const { error: signOutErr } = await deps.signOutLocal()
      if (signOutErr) {
        supabaseSignOutSuccess = false
        signOutErrMessage = signOutErr.message
      }
    } catch (err) {
      supabaseSignOutSuccess = false
      signOutErrMessage = err instanceof Error ? err.message : 'Browser sign-out failed'
    }

    const combinedWarning =
      signOutErrMessage
        ? `Signed out of app, but Supabase browser sign-out failed: ${signOutErrMessage}`
        : backendWarning

    if (combinedWarning && !destroyed) {
      emit({ authError: combinedWarning })
    }

    return {
      localStateCleared: true,
      supabaseSignOutSuccess,
      remoteRevoked,
      warning: combinedWarning,
    }
  }

  const destroy = () => {
    destroyed = true
    epoch += 1
    inFlightVerify = null
  }

  return {
    getState: () => state,
    getToken,
    initialize,
    completeSignIn,
    handleAuthStateChange,
    verifySessionProfile,
    logout,
    destroy,
  }
}
