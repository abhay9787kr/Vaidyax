import { Navigate, Outlet, useLocation } from 'react-router-dom'

import { LoadingSkeleton } from '@/components/feedback/StateFeedback'
import { AuthenticatedShell } from '@/components/layout/AuthenticatedShell'
import { useAuth } from '@/features/authentication/AuthContext'
import type { UserRole } from '@/types/api'

interface ProtectedRouteProps {
  allowedRoles: UserRole[]
}

export function ProtectedRoute({ allowedRoles }: ProtectedRouteProps) {
  const { user, isAuthenticated, isInitializing } = useAuth()
  const location = useLocation()

  if (isInitializing) {
    return (
      <div className="mx-auto max-w-4xl p-6">
        <LoadingSkeleton rows={4} />
      </div>
    )
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />
  }

  if (!allowedRoles.includes(user.role)) {
    return <Navigate to="/unauthorized" replace />
  }

  return (
    <AuthenticatedShell>
      <Outlet />
    </AuthenticatedShell>
  )
}
