import type { ReactNode } from 'react'

type BadgeTone = 'neutral' | 'teal' | 'emerald' | 'amber' | 'red' | 'blue'

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: 'border-slate-200 bg-slate-100 text-slate-700',
  teal: 'border-teal-200 bg-teal-50 text-teal-800',
  emerald: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  amber: 'border-amber-200 bg-amber-50 text-amber-800',
  red: 'border-red-200 bg-red-50 text-red-800',
  blue: 'border-sky-200 bg-sky-50 text-sky-800',
}

export function Badge({
  tone = 'neutral',
  children,
  className = '',
}: {
  tone?: BadgeTone
  children: ReactNode
  className?: string
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${TONE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  )
}

export function bedStatusTone(status: string): BadgeTone {
  if (status === 'Available') return 'emerald'
  if (status === 'Limited') return 'amber'
  if (status === 'Full') return 'red'
  return 'neutral'
}

export function consentStatusTone(status: string): BadgeTone {
  if (status === 'Active') return 'emerald'
  if (status === 'Expired') return 'amber'
  if (status === 'Revoked') return 'red'
  return 'neutral'
}
