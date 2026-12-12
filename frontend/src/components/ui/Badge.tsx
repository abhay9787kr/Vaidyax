import type { ReactNode } from 'react'

type BadgeTone = 'neutral' | 'teal' | 'emerald' | 'amber' | 'red' | 'blue'

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: 'border-[#e3e8ee] bg-[#f5f7fa] text-[#172534]',
  teal: 'border-[#cbe5e2] bg-[#eef6f5] text-[#104f59]',
  emerald: 'border-[#cce6da] bg-[#eef8f3] text-[#116b49]',
  amber: 'border-[#f4dfb8] bg-[#fff6e5] text-[#945800]',
  red: 'border-[#f5ccd4] bg-[#fff1f3] text-[#c91f42]',
  blue: 'border-[#cfe0f8] bg-[#edf4ff] text-[#2459a6]',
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
