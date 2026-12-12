import { Activity, Eye, EyeOff } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { z } from 'zod'

import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { InputField } from '@/components/ui/FormFields'
import { useAuth } from '@/features/authentication/AuthContext'
import { extractApiErrorMessage } from '@/lib/api-client'
import { getRoleHomePath } from '@/utils/format'

const loginSchema = z.object({
  email: z.string().email('Please enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
})

const DEMO_ACCOUNTS = [
  {
    role: 'Patient',
    email: 'patient.1@demo.vaidyax.in',
    password: 'demo-pass-1',
  },
  {
    role: 'Doctor',
    email: 'doctor.501@demo.vaidyax.in',
    password: 'demo-pass-501',
  },
  {
    role: 'Hospital Admin',
    email: 'hospital.admin.1001@demo.vaidyax.in',
    password: 'demo-pass-1001',
  },
  {
    role: 'Platform Admin',
    email: 'platform.admin.1041@demo.vaidyax.in',
    password: 'demo-pass-1041',
  },
  {
    role: 'Ambulance Driver',
    email: 'driver.1@demo.vaidyax.in',
    password: 'demo-pass-driver-1',
  },
]

export function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const fromPath = (location.state as { from?: string } | null)?.from

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setServerError(null)
    const parsed = loginSchema.safeParse({ email, password })
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors
      setFieldErrors({
        email: flat.email?.[0],
        password: flat.password?.[0],
      })
      return
    }
    setFieldErrors({})
    setIsSubmitting(true)
    try {
      const user = await login(parsed.data)
      const target = fromPath || getRoleHomePath(user.role)
      navigate(target, { replace: true })
    } catch (err) {
      setServerError(extractApiErrorMessage(err, 'Invalid email or password.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#f5f7fa] px-4 py-10">
      <div className="vx-page-enter w-full max-w-md space-y-6">
        <div className="text-center">
          <Link to="/" className="inline-flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#104f59] text-white">
              <Activity className="h-5 w-5" aria-hidden="true" />
            </div>
            <span className="vx-wordmark text-xl text-[#172534]">
              Vaidya<span className="text-[#f4a83b]">X</span>
            </span>
          </Link>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-[#172534]">
            Sign in to your account
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Access your patient, doctor, or hospital coordination portal.
          </p>
        </div>

        <Card className="p-6">
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {serverError ? (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
              >
                {serverError}
              </div>
            ) : null}

            <InputField
              id="email"
              label="Email address"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={fieldErrors.email}
            />

            <div className="space-y-1.5">
              <label htmlFor="password" className="block text-sm font-medium text-slate-700">
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={`min-h-10 w-full rounded-lg border bg-white px-3 py-2 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 ${
                    fieldErrors.password ? 'border-red-400' : 'border-slate-300'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-2.5 text-slate-500 hover:text-slate-700"
                >
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
              {fieldErrors.password ? (
                <p className="text-xs text-red-600">{fieldErrors.password}</p>
              ) : null}
            </div>

            <Button type="submit" className="w-full" isLoading={isSubmitting}>
              Sign In
            </Button>
          </form>

          <p className="mt-4 text-center text-xs text-slate-600">
            New patient?{' '}
            <Link to="/register" className="font-medium text-teal-700 hover:underline">
              Create a patient account
            </Link>
          </p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
              Hackathon Demo Accounts
            </h2>
            <Badge tone="amber">Synthetic Demo</Badge>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Click any role below to fill credentials for demonstration testing.
          </p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {DEMO_ACCOUNTS.map((acct) => (
              <button
                key={acct.role}
                type="button"
                onClick={() => {
                  setEmail(acct.email)
                  setPassword(acct.password)
                  setServerError(null)
                }}
                className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-left hover:border-teal-300 hover:bg-teal-50/50"
              >
                <p className="text-xs font-semibold text-slate-900">{acct.role}</p>
                <p className="truncate text-[11px] text-slate-600">{acct.email}</p>
              </button>
            ))}
          </div>
        </Card>
      </div>
    </div>
  )
}
