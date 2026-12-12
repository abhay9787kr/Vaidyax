import { Activity } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { z } from 'zod'

import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { InputField } from '@/components/ui/FormFields'
import { useAuth } from '@/features/authentication/AuthContext'
import { extractApiErrorMessage } from '@/lib/api-client'
import { getRoleHomePath } from '@/utils/format'

const registerSchema = z
  .object({
    full_name: z.string().min(2, 'Full name must be at least 2 characters.'),
    email: z.string().email('Please enter a valid email address.'),
    phone: z.string().min(7, 'Please enter a valid phone number.'),
    password: z.string().min(8, 'Password must be at least 8 characters.'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  })

export function RegisterPage() {
  const { register } = useAuth()
  const navigate = useNavigate()

  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [errors, setErrors] = useState<Record<string, string | undefined>>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setServerError(null)
    const parsed = registerSchema.safeParse({
      full_name: fullName,
      email,
      phone,
      password,
      confirmPassword,
    })
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors
      setErrors({
        full_name: flat.full_name?.[0],
        email: flat.email?.[0],
        phone: flat.phone?.[0],
        password: flat.password?.[0],
        confirmPassword: flat.confirmPassword?.[0],
      })
      return
    }
    setErrors({})
    setIsSubmitting(true)
    try {
      const user = await register({
        full_name: parsed.data.full_name,
        email: parsed.data.email,
        phone: parsed.data.phone,
        password: parsed.data.password,
        role: 'patient',
      })
      navigate(getRoleHomePath(user.role), { replace: true })
    } catch (err) {
      setServerError(extractApiErrorMessage(err, 'Registration failed.'))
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
            Create a patient account
          </h1>
          <p className="mt-1 text-sm text-[#536273]">
            Public registration creates a patient account. Admin roles are provisioned separately.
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
              id="full_name"
              label="Full name"
              placeholder="e.g. Subham Patnaik"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              error={errors.full_name}
            />
            <InputField
              id="email"
              label="Email address"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={errors.email}
            />
            <InputField
              id="phone"
              label="Phone number"
              type="tel"
              placeholder="+919876543210"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              error={errors.phone}
            />
            <InputField
              id="password"
              label="Password"
              type="password"
              placeholder="Minimum 8 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={errors.password}
            />
            <InputField
              id="confirmPassword"
              label="Confirm password"
              type="password"
              placeholder="Re-enter password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              error={errors.confirmPassword}
            />

            <Button type="submit" className="w-full" isLoading={isSubmitting}>
              Create Patient Account
            </Button>
          </form>

          <p className="mt-4 text-center text-xs text-slate-600">
            Already registered?{' '}
            <Link to="/login" className="font-medium text-teal-700 hover:underline">
              Sign in
            </Link>
          </p>
        </Card>
      </div>
    </div>
  )
}
