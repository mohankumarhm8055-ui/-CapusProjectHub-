import React, { useEffect, useState } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { authService } from '../../services/authService'
import { getAuthToken, type AuthenticatedUser } from '../../services/sessionService'

interface ProtectedRouteProps {
  children: React.ReactElement
  allowedRoles?: Array<'student' | 'faculty' | 'admin'>
}

let lastVerifiedToken: string | null = null
let lastVerifiedAtMs = 0
const SESSION_VERIFY_TTL_MS = 60_000

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children, allowedRoles }) => {
  const location = useLocation()
  const initialToken = getAuthToken()
  const hasFreshCache =
    Boolean(initialToken) &&
    initialToken === lastVerifiedToken &&
    Date.now() - lastVerifiedAtMs < SESSION_VERIFY_TTL_MS
  const [checking, setChecking] = useState<boolean>(Boolean(initialToken) && !hasFreshCache)
  const [user, setUser] = useState<AuthenticatedUser | null>(() => authService.getCurrentUser())

  useEffect(() => {
    let active = true
    const runVerify = async () => {
      const token = getAuthToken()
      if (!token) {
        lastVerifiedToken = null
        lastVerifiedAtMs = 0
        if (active) {
          setUser(null)
          setChecking(false)
        }
        return
      }
      if (token === lastVerifiedToken && Date.now() - lastVerifiedAtMs < SESSION_VERIFY_TTL_MS) {
        if (active) {
          setUser(authService.getCurrentUser())
          setChecking(false)
        }
        return
      }
      const verified = await authService.verifySession()
      if (verified) {
        lastVerifiedToken = token
        lastVerifiedAtMs = Date.now()
      } else {
        lastVerifiedToken = null
        lastVerifiedAtMs = 0
      }
      if (active) {
        setUser(verified)
        setChecking(false)
      }
    }

    void runVerify()

    const handleAuthChange = () => {
      const nextToken = getAuthToken()
      if (!nextToken) {
        lastVerifiedToken = null
        lastVerifiedAtMs = 0
      }
      setUser(authService.getCurrentUser())
    }
    window.addEventListener('cph:auth-changed', handleAuthChange)
    return () => {
      active = false
      window.removeEventListener('cph:auth-changed', handleAuthChange)
    }
  }, [location.pathname])

  if (checking) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#F8F9FA] text-slate-700 gap-3">
        <Loader2 className="w-7 h-7 animate-spin text-[#6658FF]" />
        <p className="text-sm font-semibold">Verifying academic session...</p>
      </div>
    )
  }

  if (!user) {
    return <Navigate to="/signin" state={{ from: location.pathname }} replace />
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/" replace />
  }

  return children
}

export default ProtectedRoute
