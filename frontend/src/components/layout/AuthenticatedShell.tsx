import {
  Activity,
  Ambulance,
  BedDouble,
  Bot,
  BrainCircuit,
  Building2,
  CalendarCheck2,
  CalendarClock,
  ClipboardList,
  FileText,
  FolderLock,
  LayoutDashboard,
  LogOut,
  Menu,
  Pill,
  ShieldCheck,
  Siren,
  Stethoscope,
  UserCircle,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'

import { Badge } from '@/components/ui/Badge'
import { useAuth } from '@/features/authentication/AuthContext'
import { UniversalLanguageSwitcher } from '@/features/i18n/UniversalLanguageSwitcher'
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
    { to: '/ambulance-grid', label: 'Ambulance Grid', icon: Ambulance },
    { to: '/patient/ambulance', label: 'Request Ambulance', icon: Ambulance },
    { to: '/patient/care-finder', label: 'Care Finder', icon: BrainCircuit },
    { to: '/patient/hospitals', label: 'Hospitals', icon: Building2 },
    { to: '/patient/doctors', label: 'Doctors', icon: Stethoscope },
    { to: '/patient/assistant', label: 'AI Assistant', icon: Bot },
  ],
  doctor: [
    { to: '/doctor/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/ambulance-grid', label: 'Ambulance Grid', icon: Ambulance },
    { to: '/doctor/availability', label: 'Availability', icon: CalendarClock },
    { to: '/doctor/prescriptions', label: 'Prescriptions', icon: Pill },
    { to: '/doctor/profile', label: 'Profile', icon: UserCircle },
  ],
  hospital_admin: [
    { to: '/hospital/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/ambulance-grid', label: 'Ambulance Grid', icon: Ambulance },
    { to: '/admin/ambulance', label: 'Fleet Management', icon: Ambulance },
    { to: '/hospital/bookings', label: 'Booking Requests', icon: ClipboardList },
    { to: '/hospital/inventory', label: 'Bed Inventory', icon: BedDouble },
    { to: '/hospital/doctors', label: 'Doctors', icon: Stethoscope },
    { to: '/hospital/profile', label: 'Hospital Profile', icon: Building2 },
  ],
  platform_admin: [
    { to: '/admin/dashboard', label: 'Platform Overview', icon: LayoutDashboard },
    { to: '/ambulance-grid', label: 'Ambulance Grid', icon: Ambulance },
    { to: '/admin/ambulance', label: 'Fleet Management', icon: Ambulance },
  ],
  driver: [
    { to: '/driver/ambulance', label: 'Driver Console', icon: Ambulance },
    { to: '/ambulance-grid', label: 'Ambulance Grid', icon: Activity },
  ],
}

const PATIENT_ACCOUNT_NAV: NavItem[] = [
  { to: '/patient/profile', label: 'My Profile', icon: UserCircle },
  { to: '/patient/profile?tab=bookings', label: 'My Bookings', icon: CalendarCheck2 },
  { to: '/patient/profile?tab=healthvault', label: 'HealthVault', icon: FolderLock },
  { to: '/patient/profile?tab=records', label: 'Medical Records', icon: FileText },
  { to: '/patient/profile?tab=consents', label: 'Consents', icon: ShieldCheck },
]

export function AuthenticatedShell({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const drawerRef = useRef<HTMLElement | null>(null)
  const menuTriggerRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    if (!mobileMenuOpen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    drawerRef.current?.focus()

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        setMobileMenuOpen(false)
        menuTriggerRef.current?.focus()
        return
      }
      if (e.key === 'Tab' && drawerRef.current) {
        const focusable = Array.from(
          drawerRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        )
        if (focusable.length === 0) return
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }

    window.addEventListener('keydown', handleKey)
    return () => {
      window.removeEventListener('keydown', handleKey)
      document.body.style.overflow = prevOverflow
    }
  }, [mobileMenuOpen])

  if (!user) return null

  const navItems = NAV_BY_ROLE[user.role]
  const allItems =
    user.role === 'patient' ? [...navItems, ...PATIENT_ACCOUNT_NAV] : navItems
  const currentNav =
    allItems.find((item) => {
      const [path, search] = item.to.split('?')
      if (search) {
        return location.pathname === path && location.search === `?${search}`
      }
      return location.pathname.startsWith(path) && !location.search
    }) ?? navItems.find((item) => location.pathname.startsWith(item.to))

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  const isAccountLinkActive = (to: string) => {
    const [path, search] = to.split('?')
    if (search) {
      return location.pathname === path && location.search === `?${search}`
    }
    return location.pathname === path && !location.search
  }

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between overflow-y-auto bg-white">
      <div>
        <div className="flex h-16 items-center justify-between border-b border-[#e3e8ee] px-5">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#104f59] text-white">
              <Activity className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <span className="vx-wordmark text-lg text-[#172534]">
                Vaidya<span className="text-[#f4a83b]">X</span>
              </span>
              <p className="text-[11px] font-medium text-[#536273]">The Health Bridge</p>
            </div>
          </Link>
          <button
            type="button"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl text-[#536273] hover:bg-[#f5f7fa] lg:hidden"
            onClick={() => {
              setMobileMenuOpen(false)
              menuTriggerRef.current?.focus()
            }}
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <nav className="space-y-4 p-3" aria-label="Primary navigation">
          <div>
            {user.role === 'patient' ? (
              <p className="px-3 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-[#536273]">
                Care
              </p>
            ) : null}
            <div className="space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      `flex min-h-11 items-center gap-3 rounded-xl px-3.5 py-2 text-sm transition-colors duration-150 ${
                        isActive
                          ? 'bg-[#eef6f5] font-semibold text-[#087f78]'
                          : 'font-medium text-[#536273] hover:bg-[#f5f7fa] hover:text-[#172534]'
                      }`
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </NavLink>
                )
              })}
            </div>
          </div>

          {user.role === 'patient' ? (
            <div className="border-t border-[#e3e8ee] pt-3">
              <p className="px-3 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-[#536273]">
                Account &amp; Health
              </p>
              <div className="space-y-1">
                {PATIENT_ACCOUNT_NAV.map((item) => {
                  const Icon = item.icon
                  const active = isAccountLinkActive(item.to)
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      onClick={() => setMobileMenuOpen(false)}
                      className={`flex min-h-11 items-center gap-3 rounded-xl px-3.5 py-2 text-sm transition-colors duration-150 ${
                        active
                          ? 'bg-[#eef6f5] font-semibold text-[#087f78]'
                          : 'font-medium text-[#536273] hover:bg-[#f5f7fa] hover:text-[#172534]'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{item.label}</span>
                    </Link>
                  )
                })}
              </div>
            </div>
          ) : null}
        </nav>
      </div>

      <div className="border-t border-[#e3e8ee] p-4">
        <div className="rounded-xl bg-[#f5f7fa] p-3">
          <p className="truncate text-sm font-semibold text-[#172534]">{user.full_name}</p>
          <p className="truncate text-xs text-[#536273]">{user.email}</p>
          <div className="mt-2">
            <Badge tone="teal">{formatRoleLabel(user.role)}</Badge>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#e3e8ee] bg-white px-3 py-2 text-sm font-semibold text-[#172534] transition-colors hover:bg-[#f5f7fa]"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-[#f5f7fa] text-[#172534] lg:flex">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-[#104f59] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>

      {/* Desktop persistent sidebar (240px) */}
      <aside className="hidden w-60 shrink-0 border-r border-[#e3e8ee] bg-white lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile/tablet accessible slide-over drawer */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#172534]/45"
            onClick={() => {
              setMobileMenuOpen(false)
              menuTriggerRef.current?.focus()
            }}
            aria-hidden="true"
          />
          <aside
            ref={drawerRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            className="vx-modal-enter relative z-10 w-72 max-w-[85vw] border-r border-[#e3e8ee] bg-white shadow-lg focus:outline-none"
          >
            {sidebarContent}
          </aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-[#e3e8ee] bg-white px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              ref={menuTriggerRef}
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[#e3e8ee] text-[#172534] hover:bg-[#f5f7fa] lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs text-[#536273]">
                <span className="font-semibold text-[#104f59]">VaidyaX</span>
                <span>/</span>
                <span>{formatRoleLabel(user.role)}</span>
                {currentNav ? (
                  <>
                    <span>/</span>
                    <span className="truncate font-semibold text-[#172534]">{currentNav.label}</span>
                  </>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <UniversalLanguageSwitcher />
            <span className="hidden text-xs font-medium text-[#172534] md:inline">
              {user.full_name}
            </span>
          </div>
        </header>

        <main
          id="main-content"
          className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 sm:px-6 lg:px-8"
        >
          <div key={location.pathname} className="vx-route-transition">
            {children}
          </div>
        </main>
      </div>

      {user.role === 'patient' && location.pathname !== '/patient/emergency' ? (
        <Link
          to="/patient/emergency"
          aria-label="Open Emergency SOS coordination"
          className="fixed bottom-5 right-5 z-20 inline-flex min-h-12 items-center gap-1.5 rounded-full border-2 border-white bg-[#c91f42] px-4 py-2.5 text-xs font-bold text-white shadow-md transition-transform duration-150 hover:bg-[#a91836] active:scale-95"
        >
          <Siren className="h-4 w-4" aria-hidden="true" />
          <span>SOS</span>
        </Link>
      ) : null}
    </div>
  )
}
