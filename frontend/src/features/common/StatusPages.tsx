import { ShieldAlert } from 'lucide-react'
import { Link } from 'react-router-dom'

import { Card } from '@/components/ui/Card'
import { useAuth } from '@/features/authentication/AuthContext'
import { getRoleHomePath } from '@/utils/format'

export function UnauthorizedPage() {
  const { user } = useAuth()
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <Card className="max-w-md p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
          <ShieldAlert className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-xl font-semibold text-slate-900">Access Denied</h1>
        <p className="mt-2 text-sm text-slate-600">
          Your current role does not have permission to view this page.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link
            to={user ? getRoleHomePath(user.role) : '/'}
            className="inline-flex min-h-10 items-center rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
          >
            Go to Dashboard
          </Link>
        </div>
      </Card>
    </div>
  )
}

export function NotFoundPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <Card className="max-w-md p-8 text-center">
        <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">404</p>
        <h1 className="mt-2 text-xl font-semibold text-slate-900">Page not found</h1>
        <p className="mt-2 text-sm text-slate-600">
          The page you requested does not exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex min-h-10 items-center rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
          >
            Return Home
          </Link>
        </div>
      </Card>
    </div>
  )
}
