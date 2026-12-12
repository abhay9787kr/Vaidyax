import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CalendarClock,
  CheckCircle2,
  Clock,
  Download,
  FileCheck2,
  FilePlus2,
  FileText,
  FolderLock,
  Pill,
  Trash2,
  UploadCloud,
  XCircle,
} from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'

import {
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  PaginationControls,
  SyntheticNotice,
} from '@/components/feedback/StateFeedback'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { InputField, SelectField, TextareaField } from '@/components/ui/FormFields'
import { Modal } from '@/components/ui/Modal'
import { extractApiErrorMessage } from '@/lib/api-client'
import { doctorService } from '@/services/doctor.service'
import {
  DOCUMENT_CATEGORY_LABELS,
  healthvaultService,
  type DocumentCategory,
  type HealthVaultDocument,
  type Prescription,
} from '@/services/healthvault.service'
import { formatDate, formatDateTime } from '@/utils/format'

type HealthVaultTab =
  | 'overview'
  | 'documents'
  | 'prescriptions'
  | 'appointments'
  | 'timeline'
  | 'upload'

const TABS: Array<{ id: HealthVaultTab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'documents', label: 'Documents' },
  { id: 'prescriptions', label: 'Prescriptions' },
  { id: 'appointments', label: 'Appointments' },
  { id: 'timeline', label: 'Timeline' },
  { id: 'upload', label: 'Upload Document' },
]

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024
const ALLOWED_EXTENSIONS = ['.pdf', '.jpg', '.jpeg', '.png']

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function HealthVaultPage() {
  const queryClient = useQueryClient()
  const [activeTab, setActiveTab] = useState<HealthVaultTab>('overview')

  // Documents filter state
  const [docSearch, setDocSearch] = useState('')
  const [docCategory, setDocCategory] = useState('')
  const [docSource, setDocSource] = useState('')
  const [docSort, setDocSort] = useState<'newest' | 'oldest'>('newest')
  const [docPage, setDocPage] = useState(1)
  const [selectedDoc, setSelectedDoc] = useState<HealthVaultDocument | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<HealthVaultDocument | null>(null)

  // Prescriptions & Appointments state
  const [rxPage, setRxPage] = useState(1)
  const [selectedRx, setSelectedRx] = useState<Prescription | null>(null)
  const [aptPage, setAptPage] = useState(1)
  const [newAptOpen, setNewAptOpen] = useState(false)
  const [aptDoctorId, setAptDoctorId] = useState('')
  const [aptDate, setAptDate] = useState('2026-12-20T10:30')
  const [aptReason, setAptReason] = useState('')

  // Timeline state
  const [timelineType, setTimelineType] = useState('')
  const [timelinePage, setTimelinePage] = useState(1)

  // Upload state
  const [uploadFile, setUploadFile] = useState<File | null>(null)
  const [uploadTitle, setUploadTitle] = useState('')
  const [uploadCategory, setUploadCategory] = useState<DocumentCategory>('LABORATORY_REPORT')
  const [uploadDate, setUploadDate] = useState('2026-12-12')
  const [uploadDesc, setUploadDesc] = useState('')
  const [uploadConfirmed, setUploadConfirmed] = useState(false)
  const [uploadProgress, setUploadProgress] = useState<number>(0)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null)
  const uploadAbortRef = useRef<AbortController | null>(null)

  const summaryQuery = useQuery({
    queryKey: ['healthvault', 'summary'],
    queryFn: () => healthvaultService.getSummary(),
  })

  const docsQuery = useQuery({
    queryKey: ['healthvault', 'documents', docSearch, docCategory, docSource, docSort, docPage],
    queryFn: () =>
      healthvaultService.listDocuments({
        q: docSearch || undefined,
        category: docCategory || undefined,
        source: docSource || undefined,
        sort: docSort,
        page: docPage,
        page_size: 12,
      }),
    enabled: activeTab === 'documents' || activeTab === 'overview',
  })

  const rxQuery = useQuery({
    queryKey: ['healthvault', 'prescriptions', rxPage],
    queryFn: () => healthvaultService.listMyPrescriptions(rxPage, 12),
    enabled: activeTab === 'prescriptions' || activeTab === 'overview',
  })

  const aptQuery = useQuery({
    queryKey: ['healthvault', 'appointments', aptPage],
    queryFn: () => healthvaultService.listMyAppointments(aptPage, 12),
    enabled: activeTab === 'appointments' || activeTab === 'overview',
  })

  const timelineQuery = useQuery({
    queryKey: ['healthvault', 'timeline', timelineType, timelinePage],
    queryFn: () =>
      healthvaultService.getTimeline({
        event_type: timelineType || undefined,
        page: timelinePage,
        page_size: 15,
      }),
    enabled: activeTab === 'timeline',
  })

  const doctorsQuery = useQuery({
    queryKey: ['doctors', 'for-appointment'],
    queryFn: () => doctorService.list({ page: 1, page_size: 25 }),
    enabled: newAptOpen,
  })

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['healthvault'] })
  }

  const uploadMutation = useMutation({
    mutationFn: async (formData: FormData) => {
      const controller = new AbortController()
      uploadAbortRef.current = controller
      return healthvaultService.uploadDocument(formData, setUploadProgress, controller.signal)
    },
    onSuccess: (doc) => {
      setUploadSuccess(`Uploaded "${doc.title}" as Patient-Uploaded (Unverified).`)
      setUploadError(null)
      setUploadFile(null)
      setUploadTitle('')
      setUploadDesc('')
      setUploadConfirmed(false)
      setUploadProgress(0)
      invalidateAll()
    },
    onError: (err) => {
      setUploadError(extractApiErrorMessage(err))
      setUploadProgress(0)
    },
  })

  const deleteDocMutation = useMutation({
    mutationFn: (id: number) => healthvaultService.deleteDocument(id),
    onSuccess: () => {
      setDeleteTarget(null)
      invalidateAll()
    },
  })

  const createAptMutation = useMutation({
    mutationFn: () =>
      healthvaultService.createAppointment({
        doctor_id: Number(aptDoctorId),
        scheduled_at: new Date(aptDate).toISOString(),
        reason: aptReason || undefined,
      }),
    onSuccess: () => {
      setNewAptOpen(false)
      setAptDoctorId('')
      setAptReason('')
      invalidateAll()
    },
  })

  const cancelAptMutation = useMutation({
    mutationFn: (id: number) =>
      healthvaultService.cancelAppointment(id, 'Cancelled by patient in HealthVault'),
    onSuccess: invalidateAll,
  })

  const handleUploadSubmit = (e: FormEvent) => {
    e.preventDefault()
    setUploadError(null)
    setUploadSuccess(null)

    if (!uploadFile) {
      setUploadError('Please select a PDF, JPG, JPEG, or PNG file to upload.')
      return
    }
    const lowerName = uploadFile.name.toLowerCase()
    if (!ALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext))) {
      setUploadError('Unsupported file type. Only PDF, JPG, JPEG, and PNG files are allowed.')
      return
    }
    if (uploadFile.size > MAX_UPLOAD_BYTES) {
      setUploadError('File exceeds the 10 MB maximum upload limit.')
      return
    }
    if (!uploadTitle.trim() || uploadTitle.trim().length < 2) {
      setUploadError('Please enter a descriptive document title.')
      return
    }
    if (!uploadConfirmed) {
      setUploadError(
        'Please confirm that this document is being uploaded as a patient-provided record.',
      )
      return
    }

    const fd = new FormData()
    fd.append('title', uploadTitle.trim())
    fd.append('category', uploadCategory)
    fd.append('record_date', uploadDate)
    if (uploadDesc.trim()) fd.append('description', uploadDesc.trim())
    fd.append('file', uploadFile)
    uploadMutation.mutate(fd)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-teal-700">
            <FolderLock className="h-5 w-5" aria-hidden="true" />
            <span className="text-xs font-semibold uppercase tracking-wider">
              Personal Medical Drive
            </span>
          </div>
          <h1 className="mt-1 text-2xl font-semibold text-slate-900">VaidyaX HealthVault</h1>
          <p className="mt-1 text-sm text-slate-600">
            Organize medical documents, review doctor-issued prescriptions, track appointments, and
            inspect your chronological healthcare timeline.
          </p>
        </div>

        <Button onClick={() => setActiveTab('upload')}>
          <UploadCloud className="h-4 w-4" aria-hidden="true" />
          Upload Document
        </Button>
      </div>

      <SyntheticNotice text="HealthVault stores synthetic demonstration documents in private backend storage. Patient-uploaded documents are clearly labelled as unverified and are never represented as doctor-verified records." />

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3" role="tablist">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
              activeTab === tab.id
                ? 'bg-teal-700 text-white'
                : 'bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB: OVERVIEW */}
      {activeTab === 'overview' ? (
        summaryQuery.isLoading ? (
          <LoadingSkeleton rows={4} />
        ) : summaryQuery.isError ? (
          <ErrorState
            message={extractApiErrorMessage(summaryQuery.error)}
            onRetry={() => void summaryQuery.refetch()}
          />
        ) : summaryQuery.data ? (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card className="p-4">
                <p className="text-xs font-medium text-slate-500">HealthVault Documents</p>
                <p className="mt-1 text-2xl font-semibold text-slate-900">
                  {summaryQuery.data.total_documents}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  {summaryQuery.data.patient_uploaded_documents} patient-uploaded
                </p>
              </Card>
              <Card className="p-4">
                <p className="text-xs font-medium text-slate-500">Verified Healthcare Records</p>
                <p className="mt-1 text-2xl font-semibold text-teal-700">
                  {summaryQuery.data.verified_healthcare_records}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Includes {summaryQuery.data.legacy_medical_records} clinical records
                </p>
              </Card>
              <Card className="p-4">
                <p className="text-xs font-medium text-slate-500">Issued Prescriptions</p>
                <p className="mt-1 text-2xl font-semibold text-slate-900">
                  {summaryQuery.data.issued_prescriptions}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">Doctor-issued digital Rx</p>
              </Card>
              <Card className="p-4">
                <p className="text-xs font-medium text-slate-500">Appointments</p>
                <p className="mt-1 text-2xl font-semibold text-slate-900">
                  {summaryQuery.data.upcoming_appointments}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  {summaryQuery.data.past_appointments} past / completed
                </p>
              </Card>
            </div>

            <Card className="p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-900">Recent Medical Activity</h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('timeline')}
                  className="text-xs font-medium text-teal-700 hover:underline"
                >
                  View Full Timeline
                </button>
              </div>
              {summaryQuery.data.recent_activity.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500">
                  No recent medical activity yet. Upload a document or schedule an appointment to
                  get started.
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-slate-100">
                  {summaryQuery.data.recent_activity.map((ev) => (
                    <li
                      key={ev.event_id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
                    >
                      <div>
                        <p className="font-medium text-slate-900">{ev.title}</p>
                        <p className="text-xs text-slate-500">
                          {ev.event_type} · {formatDateTime(ev.timestamp)}
                          {ev.doctor_name ? ` · ${ev.doctor_name}` : ''}
                        </p>
                      </div>
                      <Badge
                        tone={
                          ev.verification_status === 'VERIFIED_HEALTHCARE_RECORD'
                            ? 'emerald'
                            : 'amber'
                        }
                      >
                        {ev.source === 'PATIENT_UPLOADED' ? 'Patient Uploaded' : 'Verified Record'}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        ) : null
      ) : null}

      {/* TAB: DOCUMENTS */}
      {activeTab === 'documents' ? (
        <div className="space-y-4">
          <Card className="p-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="relative">
                <InputField
                  id="hv-doc-search"
                  label="Search Title or Filename"
                  placeholder="e.g. blood test, report.pdf"
                  value={docSearch}
                  onChange={(e) => {
                    setDocSearch(e.target.value)
                    setDocPage(1)
                  }}
                />
              </div>
              <SelectField
                id="hv-doc-category"
                label="Category"
                value={docCategory}
                onChange={(e) => {
                  setDocCategory(e.target.value)
                  setDocPage(1)
                }}
              >
                <option value="">All categories</option>
                {Object.entries(DOCUMENT_CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </SelectField>
              <SelectField
                id="hv-doc-source"
                label="Source"
                value={docSource}
                onChange={(e) => {
                  setDocSource(e.target.value)
                  setDocPage(1)
                }}
              >
                <option value="">All sources</option>
                <option value="PATIENT_UPLOADED">Patient Uploaded (Unverified)</option>
                <option value="DOCTOR_ISSUED">Doctor Issued (Verified)</option>
                <option value="HOSPITAL_ISSUED">Hospital Issued (Verified)</option>
              </SelectField>
              <SelectField
                id="hv-doc-sort"
                label="Sort Order"
                value={docSort}
                onChange={(e) => setDocSort(e.target.value as 'newest' | 'oldest')}
              >
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
              </SelectField>
            </div>
          </Card>

          {docsQuery.isLoading ? (
            <LoadingSkeleton rows={4} />
          ) : docsQuery.isError ? (
            <ErrorState
              message={extractApiErrorMessage(docsQuery.error)}
              onRetry={() => void docsQuery.refetch()}
            />
          ) : docsQuery.data && docsQuery.data.data.length === 0 ? (
            <EmptyState
              title="No HealthVault documents found"
              description="Upload your lab reports, imaging scans, or personal copies of prescriptions."
              action={
                <Button onClick={() => setActiveTab('upload')}>
                  <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                  Upload First Document
                </Button>
              }
            />
          ) : docsQuery.data ? (
            <div className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {docsQuery.data.data.map((doc) => (
                  <Card key={doc.id} className="flex flex-col justify-between p-4">
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <Badge
                          tone={
                            doc.verification_status === 'VERIFIED_HEALTHCARE_RECORD'
                              ? 'emerald'
                              : 'amber'
                          }
                        >
                          {doc.source === 'PATIENT_UPLOADED'
                            ? 'Patient Uploaded (Unverified)'
                            : doc.source}
                        </Badge>
                        <span className="text-[11px] text-slate-500">
                          {formatDate(doc.record_date)}
                        </span>
                      </div>
                      <h3 className="text-sm font-semibold text-slate-900">{doc.title}</h3>
                      <p className="text-xs text-slate-600">
                        {DOCUMENT_CATEGORY_LABELS[doc.category]} · {doc.original_filename} (
                        {formatFileSize(doc.file_size)})
                      </p>
                      {doc.description ? (
                        <p className="line-clamp-2 text-xs text-slate-500">{doc.description}</p>
                      ) : null}
                    </div>

                    <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setSelectedDoc(doc)}
                      >
                        Details
                      </Button>
                      <Button
                        size="sm"
                        className="flex-1"
                        onClick={() =>
                          void healthvaultService.downloadDocument(doc.id, doc.original_filename)
                        }
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        Download
                      </Button>
                      {doc.source === 'PATIENT_UPLOADED' ? (
                        <Button
                          variant="outline"
                          size="sm"
                          className="border-red-200 text-red-700 hover:bg-red-50"
                          onClick={() => setDeleteTarget(doc)}
                          aria-label={`Delete ${doc.title}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      ) : null}
                    </div>
                  </Card>
                ))}
              </div>
              <PaginationControls
                pagination={docsQuery.data.pagination}
                onPageChange={setDocPage}
              />
            </div>
          ) : null}
        </div>
      ) : null}

      {/* TAB: PRESCRIPTIONS */}
      {activeTab === 'prescriptions' ? (
        rxQuery.isLoading ? (
          <LoadingSkeleton rows={4} />
        ) : rxQuery.isError ? (
          <ErrorState
            message={extractApiErrorMessage(rxQuery.error)}
            onRetry={() => void rxQuery.refetch()}
          />
        ) : rxQuery.data && rxQuery.data.data.length === 0 ? (
          <EmptyState
            title="No doctor-issued prescriptions yet"
            description="Digital prescriptions issued by your treating doctors will appear here with PDF download support."
          />
        ) : rxQuery.data ? (
          <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              {rxQuery.data.data.map((rx) => (
                <Card key={rx.id} className="flex flex-col justify-between p-5">
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-teal-700">
                          {rx.prescription_code}
                        </p>
                        <h3 className="text-base font-semibold text-slate-900">
                          {rx.doctor_name ?? `Doctor #${rx.doctor_id}`}
                        </h3>
                        <p className="text-xs text-slate-500">
                          {rx.doctor_specialization} · {rx.hospital_name ?? 'Clinic'}
                        </p>
                      </div>
                      <Badge tone="emerald">Doctor Issued · {rx.status}</Badge>
                    </div>

                    <div className="space-y-1 rounded-lg bg-slate-50 p-3 text-xs">
                      {rx.medications.map((m, idx) => (
                        <p key={m.id ?? idx} className="text-slate-700">
                          <Pill className="mr-1 inline h-3 w-3 text-teal-700" aria-hidden="true" />
                          <strong>{m.medication_name}</strong>
                          {m.strength ? ` (${m.strength})` : ''} — {m.dosage}, {m.frequency} for{' '}
                          {m.duration}
                        </p>
                      ))}
                    </div>

                    <p className="text-[11px] text-slate-500">
                      Issued: {rx.issued_at ? formatDateTime(rx.issued_at) : 'Draft'}
                    </p>
                  </div>

                  <div className="mt-4 flex gap-2 border-t border-slate-100 pt-3">
                    <Button variant="outline" size="sm" onClick={() => setSelectedRx(rx)}>
                      View Details
                    </Button>
                    <Button
                      size="sm"
                      className="flex-1"
                      onClick={() =>
                        void healthvaultService.downloadPrescriptionPdf(
                          rx.id,
                          rx.prescription_code,
                        )
                      }
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      Download PDF
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
            <PaginationControls pagination={rxQuery.data.pagination} onPageChange={setRxPage} />
          </div>
        ) : null
      ) : null}

      {/* TAB: APPOINTMENTS */}
      {activeTab === 'appointments' ? (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button size="sm" onClick={() => setNewAptOpen(true)}>
              <CalendarClock className="h-4 w-4" aria-hidden="true" />
              Request Doctor Appointment
            </Button>
          </div>

          {aptQuery.isLoading ? (
            <LoadingSkeleton rows={4} />
          ) : aptQuery.isError ? (
            <ErrorState
              message={extractApiErrorMessage(aptQuery.error)}
              onRetry={() => void aptQuery.refetch()}
            />
          ) : aptQuery.data && aptQuery.data.data.length === 0 ? (
            <EmptyState
              title="No doctor appointments yet"
              description="Request a consultation appointment with a doctor. Note: bed reservations are managed separately under My Bookings."
            />
          ) : aptQuery.data ? (
            <div className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                {aptQuery.data.data.map((apt) => (
                  <Card key={apt.id} className="flex flex-col justify-between p-4">
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-semibold text-teal-700">
                            {apt.appointment_code}
                          </p>
                          <h3 className="text-base font-semibold text-slate-900">
                            {apt.doctor_name ?? `Doctor #${apt.doctor_id}`}
                          </h3>
                          <p className="text-xs text-slate-500">
                            {apt.specialty} · {apt.hospital_name ?? `Hospital #${apt.hospital_id}`}
                          </p>
                        </div>
                        <Badge
                          tone={
                            apt.status === 'CONFIRMED' || apt.status === 'COMPLETED'
                              ? 'emerald'
                              : apt.status === 'CANCELLED'
                                ? 'red'
                                : 'amber'
                          }
                        >
                          {apt.status}
                        </Badge>
                      </div>
                      <p className="text-xs text-slate-700">
                        Scheduled: <strong>{formatDateTime(apt.scheduled_at)}</strong>
                      </p>
                      {apt.reason ? (
                        <p className="text-xs text-slate-600">Reason: {apt.reason}</p>
                      ) : null}
                    </div>
                    {(apt.status === 'REQUESTED' || apt.status === 'CONFIRMED') && (
                      <div className="mt-3 border-t border-slate-100 pt-3">
                        <Button
                          variant="outline"
                          size="sm"
                          className="border-red-200 text-red-700 hover:bg-red-50"
                          isLoading={cancelAptMutation.isPending}
                          onClick={() => cancelAptMutation.mutate(apt.id)}
                        >
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          Cancel Appointment
                        </Button>
                      </div>
                    )}
                  </Card>
                ))}
              </div>
              <PaginationControls pagination={aptQuery.data.pagination} onPageChange={setAptPage} />
            </div>
          ) : null}
        </div>
      ) : null}

      {/* TAB: TIMELINE */}
      {activeTab === 'timeline' ? (
        <div className="space-y-4">
          <Card className="p-4">
            <div className="max-w-xs">
              <SelectField
                id="hv-timeline-filter"
                label="Filter Event Type"
                value={timelineType}
                onChange={(e) => {
                  setTimelineType(e.target.value)
                  setTimelinePage(1)
                }}
              >
                <option value="">All healthcare events</option>
                <option value="DOCUMENT">HealthVault Documents</option>
                <option value="PRESCRIPTION">Doctor Prescriptions</option>
                <option value="APPOINTMENT">Appointments</option>
                <option value="LEGACY_RECORD">Clinical Medical Records</option>
              </SelectField>
            </div>
          </Card>

          {timelineQuery.isLoading ? (
            <LoadingSkeleton rows={4} />
          ) : timelineQuery.isError ? (
            <ErrorState
              message={extractApiErrorMessage(timelineQuery.error)}
              onRetry={() => void timelineQuery.refetch()}
            />
          ) : timelineQuery.data && timelineQuery.data.data.length === 0 ? (
            <EmptyState
              title="Your medical timeline is empty"
              description="Uploaded documents, issued prescriptions, and appointments will appear here in chronological order."
            />
          ) : timelineQuery.data ? (
            <div className="space-y-3">
              {timelineQuery.data.data.map((ev) => (
                <Card key={ev.event_id} className="p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone="blue">{ev.event_type}</Badge>
                        <Badge
                          tone={
                            ev.verification_status === 'VERIFIED_HEALTHCARE_RECORD'
                              ? 'emerald'
                              : 'amber'
                          }
                        >
                          {ev.source}
                        </Badge>
                        {ev.status ? <Badge tone="neutral">{ev.status}</Badge> : null}
                      </div>
                      <h3 className="text-sm font-semibold text-slate-900">{ev.title}</h3>
                      {ev.summary ? <p className="text-xs text-slate-600">{ev.summary}</p> : null}
                      <p className="text-[11px] text-slate-500">
                        <Clock className="mr-1 inline h-3 w-3" aria-hidden="true" />
                        {formatDateTime(ev.timestamp)}
                        {ev.doctor_name ? ` · ${ev.doctor_name}` : ''}
                        {ev.hospital_name ? ` · ${ev.hospital_name}` : ''}
                      </p>
                    </div>
                  </div>
                </Card>
              ))}
              <PaginationControls
                pagination={timelineQuery.data.pagination}
                onPageChange={setTimelinePage}
              />
            </div>
          ) : null}
        </div>
      ) : null}

      {/* TAB: UPLOAD */}
      {activeTab === 'upload' ? (
        <Card className="mx-auto max-w-2xl p-6">
          <h2 className="text-base font-semibold text-slate-900">
            Upload Personal Medical Document
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Accepted formats: PDF, JPG, JPEG, PNG (max 10 MB). Files are stored privately and
            labelled as <strong>Patient Uploaded (Unverified)</strong>.
          </p>

          <form onSubmit={handleUploadSubmit} className="mt-4 space-y-4">
            <div>
              <label
                htmlFor="hv-upload-file"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Select File
              </label>
              <input
                id="hv-upload-file"
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                onChange={(e) => {
                  const f = e.target.files?.[0] ?? null
                  setUploadFile(f)
                  if (f && !uploadTitle) {
                    setUploadTitle(f.name.replace(/\.[^.]+$/, ''))
                  }
                }}
                className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <InputField
                id="hv-upload-title"
                label="Document Title"
                required
                placeholder="e.g. Complete Blood Count Report"
                value={uploadTitle}
                onChange={(e) => setUploadTitle(e.target.value)}
              />
              <SelectField
                id="hv-upload-cat"
                label="Document Category"
                value={uploadCategory}
                onChange={(e) => setUploadCategory(e.target.value as DocumentCategory)}
              >
                {Object.entries(DOCUMENT_CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </SelectField>
            </div>

            <InputField
              id="hv-upload-date"
              label="Record Date"
              type="date"
              required
              value={uploadDate}
              onChange={(e) => setUploadDate(e.target.value)}
            />

            <TextareaField
              id="hv-upload-desc"
              label="Description (optional)"
              rows={2}
              placeholder="Optional notes about this document..."
              value={uploadDesc}
              onChange={(e) => setUploadDesc(e.target.value)}
            />

            <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={uploadConfirmed}
                onChange={(e) => setUploadConfirmed(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-700"
              />
              <span>
                I confirm this file is a patient-provided document and understand it will be marked as{' '}
                <strong>PATIENT_UPLOADED (Unverified)</strong>, distinct from doctor-issued records.
              </span>
            </label>

            {uploadMutation.isPending ? (
              <div className="space-y-1">
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full bg-teal-600 transition-all"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Uploading... {uploadProgress}%</span>
                  <button
                    type="button"
                    onClick={() => uploadAbortRef.current?.abort()}
                    className="text-red-700 hover:underline"
                  >
                    Cancel Upload
                  </button>
                </div>
              </div>
            ) : null}

            {uploadError ? (
              <p role="alert" className="rounded-lg bg-red-50 p-2.5 text-xs text-red-700">
                {uploadError}
              </p>
            ) : null}
            {uploadSuccess ? (
              <p
                role="status"
                className="flex items-center gap-1.5 rounded-lg bg-emerald-50 p-2.5 text-xs text-emerald-800"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{uploadSuccess}</span>
              </p>
            ) : null}

            <div className="flex justify-end gap-2">
              <Button type="submit" isLoading={uploadMutation.isPending}>
                <FileCheck2 className="h-4 w-4" aria-hidden="true" />
                Upload to HealthVault
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      {/* Document Detail Modal */}
      <Modal
        open={selectedDoc !== null}
        onClose={() => setSelectedDoc(null)}
        title={selectedDoc?.title ?? 'Document Details'}
      >
        {selectedDoc ? (
          <div className="space-y-3 text-xs text-slate-700">
            <div className="flex flex-wrap gap-2">
              <Badge
                tone={
                  selectedDoc.verification_status === 'VERIFIED_HEALTHCARE_RECORD'
                    ? 'emerald'
                    : 'amber'
                }
              >
                {selectedDoc.source}
              </Badge>
              <Badge tone="neutral">{DOCUMENT_CATEGORY_LABELS[selectedDoc.category]}</Badge>
            </div>
            <p>
              <strong>Filename:</strong> {selectedDoc.original_filename} (
              {formatFileSize(selectedDoc.file_size)})
            </p>
            <p>
              <strong>MIME Type:</strong> {selectedDoc.mime_type}
            </p>
            <p>
              <strong>SHA-256:</strong>{' '}
              <code className="break-all text-[11px]">{selectedDoc.sha256_checksum}</code>
            </p>
            <p>
              <strong>Record Date:</strong> {formatDate(selectedDoc.record_date)}
            </p>
            {selectedDoc.description ? (
              <p>
                <strong>Description:</strong> {selectedDoc.description}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2 pt-2">
              <Button
                size="sm"
                onClick={() =>
                  void healthvaultService.downloadDocument(
                    selectedDoc.id,
                    selectedDoc.original_filename,
                  )
                }
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Download Original
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void healthvaultService.downloadDocumentSummaryPdf(selectedDoc.id)}
              >
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                Summary PDF
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Delete Patient-Uploaded Document"
      >
        <p className="text-sm text-slate-600">
          Are you sure you want to archive and remove{' '}
          <strong>{deleteTarget?.title}</strong>? Audit history will be preserved.
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setDeleteTarget(null)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            isLoading={deleteDocMutation.isPending}
            onClick={() => deleteTarget && deleteDocMutation.mutate(deleteTarget.id)}
          >
            Confirm Delete
          </Button>
        </div>
      </Modal>

      {/* Prescription Detail Modal */}
      <Modal
        open={selectedRx !== null}
        onClose={() => setSelectedRx(null)}
        title={selectedRx ? `Prescription ${selectedRx.prescription_code}` : 'Prescription'}
      >
        {selectedRx ? (
          <div className="space-y-3 text-xs text-slate-700">
            <p>
              <strong>Doctor:</strong> {selectedRx.doctor_name} ({selectedRx.doctor_specialization})
            </p>
            <p>
              <strong>Hospital:</strong> {selectedRx.hospital_name ?? 'Independent'}
            </p>
            <p>
              <strong>Clinical Instructions:</strong>{' '}
              {selectedRx.clinical_instructions ?? 'None recorded'}
            </p>
            <div className="space-y-1.5 rounded-lg bg-slate-50 p-3">
              {selectedRx.medications.map((m, idx) => (
                <div key={m.id ?? idx} className="border-b border-slate-200 pb-1.5 last:border-0">
                  <p className="font-semibold text-slate-900">
                    {m.medication_name} {m.strength ? `(${m.strength})` : ''}
                  </p>
                  <p>
                    {m.dosage} · {m.frequency} · {m.duration}
                    {m.instructions ? ` — ${m.instructions}` : ''}
                  </p>
                </div>
              ))}
            </div>
            <Button
              size="sm"
              className="w-full"
              onClick={() =>
                void healthvaultService.downloadPrescriptionPdf(
                  selectedRx.id,
                  selectedRx.prescription_code,
                )
              }
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Download Prescription PDF
            </Button>
          </div>
        ) : null}
      </Modal>

      {/* Request Appointment Modal */}
      <Modal
        open={newAptOpen}
        onClose={() => setNewAptOpen(false)}
        title="Request Doctor Appointment"
      >
        <div className="space-y-3">
          <SelectField
            id="apt-doctor"
            label="Select Doctor"
            value={aptDoctorId}
            onChange={(e) => setAptDoctorId(e.target.value)}
          >
            <option value="">Choose a doctor...</option>
            {doctorsQuery.data?.data.map((d) => (
              <option key={d.id} value={d.id}>
                {d.full_name} ({d.specialization})
              </option>
            ))}
          </SelectField>
          <InputField
            id="apt-datetime"
            label="Preferred Date & Time"
            type="datetime-local"
            value={aptDate}
            onChange={(e) => setAptDate(e.target.value)}
          />
          <TextareaField
            id="apt-reason"
            label="Reason for Visit (optional)"
            rows={2}
            value={aptReason}
            onChange={(e) => setAptReason(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setNewAptOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={!aptDoctorId}
              isLoading={createAptMutation.isPending}
              onClick={() => createAptMutation.mutate()}
            >
              Submit Request
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
