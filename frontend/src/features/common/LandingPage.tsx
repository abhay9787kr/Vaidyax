import {
  Activity,
  ArrowRight,
  BedDouble,
  FileText,
  Languages,
  ShieldCheck,
  Siren,
  Stethoscope,
} from 'lucide-react'
import { Link } from 'react-router-dom'

import { Badge } from '@/components/ui/Badge'
import { Card } from '@/components/ui/Card'
import { useAuth } from '@/features/authentication/AuthContext'
import { getRoleHomePath } from '@/utils/format'

const FEATURES = [
  {
    icon: Siren,
    title: 'Emergency Hospital Discovery',
    description:
      'Locate nearby emergency-ready hospitals in Odisha with Haversine distance estimates and direct contact details.',
    status: 'Live Demo',
  },
  {
    icon: BedDouble,
    title: 'Hospital Bed Availability',
    description:
      'Inspect General, ICU, Emergency, HDU, and Pediatric ICU bed capacity across synthetic hospital inventories.',
    status: 'Live Demo',
  },
  {
    icon: Stethoscope,
    title: 'Doctor Discovery',
    description:
      'Search doctors by specialty, city, language, and consultation mode, and view scheduled availability slots.',
    status: 'Live Demo',
  },
  {
    icon: FileText,
    title: 'Personal Medical Records',
    description:
      'Organize prescriptions, lab reports, diagnostic summaries, and consultation notes in one structured timeline.',
    status: 'Live Demo',
  },
  {
    icon: ShieldCheck,
    title: 'Consent-Based Record Sharing',
    description:
      'Grant time-bound, purpose-specific access to clinicians and revoke consent at any time with audit logging.',
    status: 'Live Demo',
  },
  {
    icon: Languages,
    title: 'Multilingual AI & Voice Assistance',
    description:
      'Planned conversational triage and voice navigation in English, Hindi, and Odia.',
    status: 'Upcoming',
  },
]

export function LandingPage() {
  const { user, isAuthenticated } = useAuth()

  return (
    <div className="min-h-screen bg-white text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-700 text-white">
              <Activity className="h-5 w-5" aria-hidden="true" />
            </div>
            <span className="text-base font-semibold tracking-tight text-slate-900">VaidyaX</span>
          </Link>

          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
            <a href="#top" className="hover:text-teal-700">
              Home
            </a>
            <a href="#how-it-works" className="hover:text-teal-700">
              How it works
            </a>
            <a href="#services" className="hover:text-teal-700">
              Healthcare services
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              to="/emergency"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-100"
            >
              <Siren className="h-4 w-4" aria-hidden="true" />
              SOS
            </Link>
            {isAuthenticated && user ? (
              <Link
                to={getRoleHomePath(user.role)}
                className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
              >
                Open Dashboard
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="inline-flex min-h-10 items-center rounded-lg px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  className="inline-flex min-h-10 items-center rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
                >
                  Get started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main id="top">
        <section className="border-b border-slate-100 bg-slate-50/70 py-16 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-3xl">
              <Badge tone="teal">Swasthya Setu · Innovate Odisha Hackathon</Badge>
              <h1 className="mt-4 text-3xl font-semibold tracking-tight text-slate-900 sm:text-5xl">
                Healthcare, connected when it matters most.
              </h1>
              <p className="mt-4 text-base leading-7 text-slate-600 sm:text-lg">
                Find suitable hospitals, discover doctors and manage your health records through
                one connected healthcare platform.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link
                  to={isAuthenticated && user ? getRoleHomePath(user.role) : '/login'}
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-teal-800"
                >
                  Find Healthcare
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  to="/register"
                  className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Get Started
                </Link>
              </div>
            </div>
          </div>
        </section>

        <section id="services" className="py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
                Core Platform Capabilities
              </h2>
              <p className="mt-2 text-sm text-slate-600">
                Built around transparent hospital discovery, doctor navigation, and patient-first
                consent governance.
              </p>
            </div>

            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((feat) => {
                const Icon = feat.icon
                return (
                  <Card key={feat.title} className="p-5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <Badge tone={feat.status === 'Upcoming' ? 'amber' : 'emerald'}>
                        {feat.status}
                      </Badge>
                    </div>
                    <h3 className="mt-4 text-base font-semibold text-slate-900">{feat.title}</h3>
                    <p className="mt-2 text-sm leading-6 text-slate-600">{feat.description}</p>
                  </Card>
                )
              })}
            </div>
          </div>
        </section>

        <section id="how-it-works" className="border-t border-slate-200 bg-slate-50 py-14">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <h2 className="text-xl font-semibold text-slate-900">How VaidyaX Works</h2>
            <div className="mt-6 grid gap-6 md:grid-cols-3">
              <Card className="p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
                  01 · Discover
                </p>
                <p className="mt-2 text-sm text-slate-700">
                  Search Odisha hospitals by city, emergency readiness, and bed category, or locate
                  nearby facilities using your coordinates.
                </p>
              </Card>
              <Card className="p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
                  02 · Connect
                </p>
                <p className="mt-2 text-sm text-slate-700">
                  Browse verified specialist profiles, spoken languages, consultation fees, and
                  scheduled availability windows.
                </p>
              </Card>
              <Card className="p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
                  03 · Control Consent
                </p>
                <p className="mt-2 text-sm text-slate-700">
                  Keep medical records under your ownership and grant or revoke time-bound access to
                  clinicians with full audit logging.
                </p>
              </Card>
            </div>
          </div>
        </section>

        <section className="border-t border-slate-200 bg-white py-10">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-950">
              <p className="font-semibold">Synthetic Data &amp; Hackathon Transparency Notice</p>
              <p className="mt-1 text-xs leading-5 text-amber-900">
                VaidyaX is a hackathon demonstration using 5,850 synthetic Odisha hospital, bed,
                doctor, patient, and medical record entries. It is not connected to live hospital
                systems, and bed counts shown do not represent verified real-world availability.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-500">
        VaidyaX — The Health Bridge · Innovate Odisha Hackathon (Swasthya Setu)
      </footer>
    </div>
  )
}
