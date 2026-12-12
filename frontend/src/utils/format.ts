import type { UserRole } from '@/types/api'

export function getRoleHomePath(role: UserRole): string {
  switch (role) {
    case 'patient':
      return '/patient/dashboard'
    case 'doctor':
      return '/doctor/dashboard'
    case 'hospital_admin':
      return '/hospital/dashboard'
    case 'platform_admin':
      return '/admin/dashboard'
    case 'driver':
      return '/driver/ambulance'
  }
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
  }).format(date)
}

export function formatRoleLabel(role: UserRole): string {
  switch (role) {
    case 'patient':
      return 'Patient'
    case 'doctor':
      return 'Doctor'
    case 'hospital_admin':
      return 'Hospital Admin'
    case 'platform_admin':
      return 'Platform Admin'
    case 'driver':
      return 'Ambulance Driver'
  }
}
