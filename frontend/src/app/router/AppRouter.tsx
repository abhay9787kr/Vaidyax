import { Activity } from 'lucide-react'
import { lazy, Suspense } from 'react'
import { Link, Route, Routes } from 'react-router-dom'

import { AuthenticatedShell } from '@/components/layout/AuthenticatedShell'
import { LoadingSkeleton } from '@/components/feedback/StateFeedback'
import { useAuth } from '@/features/authentication/AuthContext'
import { ProtectedRoute } from '@/features/authentication/ProtectedRoute'
import { UniversalLanguageSwitcher } from '@/features/i18n/UniversalLanguageSwitcher'

const LandingPage = lazy(() =>
  import('@/features/common/LandingPage').then((m) => ({ default: m.LandingPage })),
)
const LoginPage = lazy(() =>
  import('@/features/authentication/LoginPage').then((m) => ({ default: m.LoginPage })),
)
const RegisterPage = lazy(() =>
  import('@/features/authentication/RegisterPage').then((m) => ({ default: m.RegisterPage })),
)
const UnauthorizedPage = lazy(() =>
  import('@/features/common/StatusPages').then((m) => ({ default: m.UnauthorizedPage })),
)
const NotFoundPage = lazy(() =>
  import('@/features/common/StatusPages').then((m) => ({ default: m.NotFoundPage })),
)

const PatientDashboardPage = lazy(() =>
  import('@/features/patient/PatientDashboardPage').then((m) => ({
    default: m.PatientDashboardPage,
  })),
)
const EmergencyDiscoveryPage = lazy(() =>
  import('@/features/emergency/EmergencyDiscoveryPage').then((m) => ({
    default: m.EmergencyDiscoveryPage,
  })),
)
const CareFinderPage = lazy(() =>
  import('@/features/patient/CareFinderPage').then((m) => ({ default: m.CareFinderPage })),
)
const HospitalAvailabilityPage = lazy(() =>
  import('@/features/patient/HospitalAvailabilityPage').then((m) => ({
    default: m.HospitalAvailabilityPage,
  })),
)
const PatientBookingsPage = lazy(() =>
  import('@/features/patient/PatientBookingsPage').then((m) => ({
    default: m.PatientBookingsPage,
  })),
)
const NavigationPage = lazy(() =>
  import('@/features/navigation/NavigationPage').then((m) => ({
    default: m.NavigationPage,
  })),
)
const HealthVaultPage = lazy(() =>
  import('@/features/healthvault/HealthVaultPage').then((m) => ({
    default: m.HealthVaultPage,
  })),
)
const DoctorPrescriptionsPage = lazy(() =>
  import('@/features/doctors/DoctorPrescriptionsPage').then((m) => ({
    default: m.DoctorPrescriptionsPage,
  })),
)
const HospitalsPage = lazy(() =>
  import('@/features/hospitals/HospitalsPage').then((m) => ({ default: m.HospitalsPage })),
)
const DoctorsPage = lazy(() =>
  import('@/features/doctors/DoctorsPage').then((m) => ({ default: m.DoctorsPage })),
)
const AssistantPage = lazy(() =>
  import('@/features/ai-assistant/AssistantPage').then((m) => ({ default: m.AssistantPage })),
)
const MedicalRecordsPage = lazy(() =>
  import('@/features/medical-records/MedicalRecordsPage').then((m) => ({
    default: m.MedicalRecordsPage,
  })),
)
const ConsentsPage = lazy(() =>
  import('@/features/patient/ConsentsPage').then((m) => ({ default: m.ConsentsPage })),
)
const PatientProfilePage = lazy(() =>
  import('@/features/patient/PatientProfilePage').then((m) => ({ default: m.PatientProfilePage })),
)

const DoctorDashboardPage = lazy(() =>
  import('@/features/doctors/DoctorPortalPages').then((m) => ({
    default: m.DoctorDashboardPage,
  })),
)
const DoctorProfilePage = lazy(() =>
  import('@/features/doctors/DoctorPortalPages').then((m) => ({ default: m.DoctorProfilePage })),
)
const DoctorAvailabilityPage = lazy(() =>
  import('@/features/doctors/DoctorPortalPages').then((m) => ({
    default: m.DoctorAvailabilityPage,
  })),
)

const HospitalDashboardPage = lazy(() =>
  import('@/features/administration/HospitalPortalPages').then((m) => ({
    default: m.HospitalDashboardPage,
  })),
)
const HospitalBookingsPage = lazy(() =>
  import('@/features/administration/HospitalBookingsPage').then((m) => ({
    default: m.HospitalBookingsPage,
  })),
)
const HospitalInventoryPage = lazy(() =>
  import('@/features/administration/HospitalPortalPages').then((m) => ({
    default: m.HospitalInventoryPage,
  })),
)
const HospitalDoctorsPage = lazy(() =>
  import('@/features/administration/HospitalPortalPages').then((m) => ({
    default: m.HospitalDoctorsPage,
  })),
)
const HospitalProfilePage = lazy(() =>
  import('@/features/administration/HospitalPortalPages').then((m) => ({
    default: m.HospitalProfilePage,
  })),
)

const AdminDashboardPage = lazy(() =>
  import('@/features/administration/AdminDashboardPage').then((m) => ({
    default: m.AdminDashboardPage,
  })),
)
const AmbulanceCommandCentrePage = lazy(() =>
  import('@/features/ambulance/AmbulanceCommandCentrePage').then((m) => ({
    default: m.AmbulanceCommandCentrePage,
  })),
)
const PatientAmbulancePage = lazy(() =>
  import('@/features/ambulance/PatientAmbulancePage').then((m) => ({
    default: m.PatientAmbulancePage,
  })),
)
const DriverAmbulancePage = lazy(() =>
  import('@/features/ambulance/DriverAmbulancePage').then((m) => ({
    default: m.DriverAmbulancePage,
  })),
)
const AdminAmbulancePage = lazy(() =>
  import('@/features/ambulance/AdminAmbulancePage').then((m) => ({
    default: m.AdminAmbulancePage,
  })),
)

function RouteFallback() {
  return (
    <div className="mx-auto max-w-5xl p-6">
      <LoadingSkeleton rows={4} />
    </div>
  )
}

function PublicOrAuthenticatedSosRoute() {
  const { isAuthenticated, user } = useAuth()
  if (isAuthenticated && user) {
    return (
      <AuthenticatedShell>
        <EmergencyDiscoveryPage />
      </AuthenticatedShell>
    )
  }
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-700 text-white">
              <Activity className="h-4 w-4" aria-hidden="true" />
            </div>
            <span className="text-base font-semibold text-slate-900">VaidyaX SOS</span>
          </Link>
          <div className="flex items-center gap-3 text-sm">
            <UniversalLanguageSwitcher />
            <Link to="/" className="text-slate-600 hover:text-slate-900">
              Home
            </Link>
            <Link
              to="/login"
              className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-800"
            >
              Sign In
            </Link>
          </div>
        </div>
      </header>
      <main className="vx-route-transition mx-auto max-w-7xl p-4 sm:p-6">
        <EmergencyDiscoveryPage />
      </main>
    </div>
  )
}

export function AppRouter() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/unauthorized" element={<UnauthorizedPage />} />
        <Route path="/emergency" element={<PublicOrAuthenticatedSosRoute />} />
        <Route path="/patient/emergency" element={<PublicOrAuthenticatedSosRoute />} />

        <Route element={<ProtectedRoute allowedRoles={['patient']} />}>
          <Route path="/patient/dashboard" element={<PatientDashboardPage />} />
          <Route path="/patient/care-finder" element={<CareFinderPage />} />
          <Route
            path="/patient/hospitals/:hospitalId/availability"
            element={<HospitalAvailabilityPage />}
          />
          <Route path="/patient/bookings" element={<PatientBookingsPage />} />
          <Route path="/patient/navigation" element={<NavigationPage />} />
          <Route path="/patient/healthvault" element={<HealthVaultPage />} />
          <Route path="/patient/hospitals" element={<HospitalsPage />} />
          <Route path="/patient/doctors" element={<DoctorsPage />} />
          <Route path="/patient/assistant" element={<AssistantPage />} />
          <Route path="/patient/records" element={<MedicalRecordsPage />} />
          <Route path="/patient/consents" element={<ConsentsPage />} />
          <Route path="/patient/profile" element={<PatientProfilePage />} />
        </Route>

        <Route element={<ProtectedRoute allowedRoles={['doctor']} />}>
          <Route path="/doctor/dashboard" element={<DoctorDashboardPage />} />
          <Route path="/doctor/profile" element={<DoctorProfilePage />} />
          <Route path="/doctor/availability" element={<DoctorAvailabilityPage />} />
          <Route path="/doctor/prescriptions" element={<DoctorPrescriptionsPage />} />
        </Route>

        <Route element={<ProtectedRoute allowedRoles={['hospital_admin']} />}>
          <Route path="/hospital/dashboard" element={<HospitalDashboardPage />} />
          <Route path="/hospital/bookings" element={<HospitalBookingsPage />} />
          <Route path="/hospital/inventory" element={<HospitalInventoryPage />} />
          <Route path="/hospital/doctors" element={<HospitalDoctorsPage />} />
          <Route path="/hospital/profile" element={<HospitalProfilePage />} />
        </Route>

        <Route element={<ProtectedRoute allowedRoles={['platform_admin']} />}>
          <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
        </Route>

        <Route
          element={
            <ProtectedRoute
              allowedRoles={['patient', 'doctor', 'hospital_admin', 'platform_admin', 'driver']}
            />
          }
        >
          <Route path="/ambulance-grid" element={<AmbulanceCommandCentrePage />} />
        </Route>

        <Route element={<ProtectedRoute allowedRoles={['patient']} />}>
          <Route path="/patient/ambulance" element={<PatientAmbulancePage />} />
        </Route>

        <Route element={<ProtectedRoute allowedRoles={['driver']} />}>
          <Route path="/driver/ambulance" element={<DriverAmbulancePage />} />
        </Route>

        <Route element={<ProtectedRoute allowedRoles={['hospital_admin', 'platform_admin']} />}>
          <Route path="/admin/ambulance" element={<AdminAmbulancePage />} />
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  )
}
