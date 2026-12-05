import { ref } from 'vue'

const ADMIN_STORAGE_KEY = 'tennis_elo_admin_auth_v1'
const DEFAULT_ADMIN_PIN = '123456'
const ONE_DAY_MS = 24 * 60 * 60 * 1000

const getExpectedPin = (): string => {
  const configured = (
    import.meta.env.VITE_ADMIN_PIN ??
    import.meta.env.VITE_ADMIN_PASSWORD ??
    ''
  ).trim()
  return configured || DEFAULT_ADMIN_PIN
}

const isDefaultPin = !(
  import.meta.env.VITE_ADMIN_PIN ??
  import.meta.env.VITE_ADMIN_PASSWORD ??
  ''
).trim()

const clearLegacySessionStorage = () => {
  try {
    sessionStorage.removeItem(ADMIN_STORAGE_KEY)
  } catch {
    // Ignore storage errors.
  }
}

const isAuthenticated = ref<boolean>(false)

/**
 * Checks whether a valid, unexpired (< 24h) Admin session exists in `localStorage`.
 * Keeps the shared reactive `isAuthenticated` ref synchronized.
 */
export const checkAdminAuth = (): boolean => {
  clearLegacySessionStorage()
  try {
    const raw = localStorage.getItem(ADMIN_STORAGE_KEY)
    if (!raw) {
      isAuthenticated.value = false
      return false
    }
    const parsed = JSON.parse(raw) as { expiresAt?: unknown }
    if (typeof parsed.expiresAt !== 'number' || !Number.isFinite(parsed.expiresAt)) {
      localStorage.removeItem(ADMIN_STORAGE_KEY)
      isAuthenticated.value = false
      return false
    }
    if (Date.now() >= parsed.expiresAt) {
      localStorage.removeItem(ADMIN_STORAGE_KEY)
      isAuthenticated.value = false
      return false
    }
    isAuthenticated.value = true
    return true
  } catch {
    try {
      localStorage.removeItem(ADMIN_STORAGE_KEY)
    } catch {
      // Ignore storage errors.
    }
    isAuthenticated.value = false
    return false
  }
}

// Initialize shared state from localStorage on module load.
checkAdminAuth()

/** 6-digit PIN gate for Admin privileges, persisted in `localStorage` for 24 hours. */
export function useAdminAuth() {
  const login = (pin: string): boolean => {
    const trimmed = pin.trim()
    if (trimmed === getExpectedPin()) {
      isAuthenticated.value = true
      try {
        localStorage.setItem(
          ADMIN_STORAGE_KEY,
          JSON.stringify({ expiresAt: Date.now() + ONE_DAY_MS }),
        )
      } catch {
        // Ignore storage quota/privacy mode errors; in-memory state still authenticates.
      }
      return true
    }
    return false
  }

  const logout = () => {
    isAuthenticated.value = false
    clearLegacySessionStorage()
    try {
      localStorage.removeItem(ADMIN_STORAGE_KEY)
    } catch {
      // Ignore storage errors.
    }
  }

  return {
    isAuthenticated,
    isDefaultPin,
    checkAuth: checkAdminAuth,
    login,
    logout,
  }
}
