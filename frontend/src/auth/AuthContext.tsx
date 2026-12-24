import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react'
import {
  loginUser,
  registerUser,
  type AuthenticatedRequest,
  type UserPublic,
} from '../services/api'

interface AuthContextValue {
  user: UserPublic | null
  accessToken: string | null
  isAuthenticated: boolean
  isInitializing: boolean
  login: (email: string, password: string) => Promise<void>
  register: (name: string, email: string, password: string) => Promise<UserPublic>
  logout: () => void
  authenticatedRequest: () => AuthenticatedRequest
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: PropsWithChildren) {
  const [user, setUser] = useState<UserPublic | null>(null)
  const [accessToken, setAccessToken] = useState<string | null>(null)
  const [isInitializing, setIsInitializing] = useState(true)

  useEffect(() => {
    setIsInitializing(false)
  }, [])

  const logout = useCallback(() => {
    setUser(null)
    setAccessToken(null)
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    const result = await loginUser(email, password)
    setUser(result.user)
    setAccessToken(result.access_token)
  }, [])

  const register = useCallback(
    (name: string, email: string, password: string) =>
      registerUser(name, email, password),
    [],
  )

  const authenticatedRequest = useCallback((): AuthenticatedRequest => {
    if (!accessToken) {
      throw new Error('Authentication is required for this request.')
    }
    return { accessToken, onUnauthorized: logout }
  }, [accessToken, logout])

  const value = useMemo(
    () => ({
      user,
      accessToken,
      isAuthenticated: user !== null && accessToken !== null,
      isInitializing,
      login,
      register,
      logout,
      authenticatedRequest,
    }),
    [
      user,
      accessToken,
      isInitializing,
      login,
      register,
      logout,
      authenticatedRequest,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider.')
  }
  return context
}
