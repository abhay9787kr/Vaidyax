import {
  Activity,
  BedDouble,
  Bot,
  BrainCircuit,
  Building2,
  CalendarClock,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Menu,
  Pill,
  Siren,
  Stethoscope,
  UserCircle,
  X,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'

import { Badge } from '@/components/ui/Badge'
import { useAuth } from '@/features/authentication/AuthContext'
import type { UserRole } from '@/types/api'
import { formatRoleLabel } from '@/utils/format'

interface NavItem {
  to: string
  label: string
  icon: typeof LayoutDashboard
}

const NAV_BY_ROLE: Record<UserRole, NavItem[]> = {
  patient: [
    { to: '/patient/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/patient/emergency', label: 'Emergency SOS', icon: Siren },
    { to: '/patient/care-finder', label: 'Care Finder', icon: BrainCircuit },
    { to: '/patient/hospitals', label: 'Hospitals', icon: Building2 },
    { to: '/patient/doctors', label: 'Doctors', icon: Stethoscope },
    { to: '/patient/assistant', label: 'AI Assistant', icon: Bot },
    { to: '/patient/profile', label: 'My Profile', icon: UserCircle },
  ],
  doctor: [
    { to: '/doctor/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/doctor/availability', label: 'Availability', icon: CalendarClock },
    { to: '/doctor/prescriptions', label: 'Prescriptions', icon: Pill },
    { to: '/doctor/profile', label: 'Profile', icon: UserCircle },
  ],
  hospital_admin: [
    { to: '/hospital/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/hospital/bookings', label: 'Booking Requests', icon: ClipboardList },
    { to: '/hospital/inventory', label: 'Bed Inventory', icon: BedDouble },
    { to: '/hospital/doctors', label: 'Doctors', icon: Stethoscope },
    { to: '/hospital/profile', label: 'Hospital Profile', icon: Building2 },
  ],
  platform_admin: [{ to: '/admin/dashboard', label: 'Platform Overview', icon: LayoutDashboard }],
}

export function AuthenticatedShell({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  if (!user) return null

  const navItems = NAV_BY_ROLE[user.role]
  const currentNav = navItems.find((item) => location.pathname.startsWith(item.to))

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-white">
      <div>
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-700 text-white">
              <Activity className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <span className="text-base font-semibold tracking-tight text-slate-900">
                VaidyaX
              </span>
              <p className="text-[11px] font-medium text-slate-500">The Health Bridge</p>
            </div>
          </Link>
          <button
            type="button"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="space-y-1 p-3" aria-label="Primary navigation">
          {navItems.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `flex min-h-10 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-teal-50 text-teal-800'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            )
          })}
        </nav>
      </div>

      <div className="border-t border-slate-200 p-4">
        <div className="rounded-lg bg-slate-50 p-3">
          <p className="truncate text-sm font-medium text-slate-900">{user.full_name}</p>
          <p className="truncate text-xs text-slate-500">{user.email}</p>
          <div className="mt-2">
            <Badge tone="teal">{formatRoleLabel(user.role)}</Badge>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="mt-3 flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 lg:flex">
      {/* Desktop persistent sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile/tablet slide-over drawer */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] border-r border-slate-200 bg-white shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                <span>VaidyaX</span>
                <span>/</span>
                <span>{formatRoleLabel(user.role)}</span>
                {currentNav ? (
                  <>
                    <span>/</span>
                    <span className="truncate font-medium text-slate-800">{currentNav.label}</span>
                  </>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Badge tone="amber" className="hidden sm:inline-flex">
              Synthetic Demo Data
            </Badge>
            <span className="hidden text-xs font-medium text-slate-700 md:inline">
              {user.full_name}
            </span>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  )
}
