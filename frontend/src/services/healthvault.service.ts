import { apiClient } from '@/lib/api-client'
import type { ApiResponse, PaginatedResponse } from '@/types/api'

export type DocumentCategory =
  | 'LABORATORY_REPORT'
  | 'BLOOD_TEST_REPORT'
  | 'RADIOLOGY_IMAGING'
  | 'DISCHARGE_SUMMARY'
  | 'PRESCRIPTION'
  | 'CONSULTATION_REPORT'
  | 'VACCINATION_RECORD'
  | 'MEDICAL_CERTIFICATE'
  | 'OTHER'

export type DocumentSource =
  | 'PATIENT_UPLOADED'
  | 'DOCTOR_ISSUED'
  | 'HOSPITAL_ISSUED'
  | 'SYSTEM_GENERATED'

export type VerificationStatus =
  | 'UNVERIFIED_PATIENT_UPLOAD'
  | 'VERIFIED_HEALTHCARE_RECORD'

export interface HealthVaultDocument {
  id: number
  patient_id: number
  title: string
  category: DocumentCategory
  description: string | null
  original_filename: string
  mime_type: string
  file_size: number
  sha256_checksum: string
  source: DocumentSource
  verification_status: VerificationStatus
  hospital_id: number | null
  hospital_name: string | null
  doctor_id: number | null
  doctor_name: string | null
  appointment_id: number | null
  record_date: string
  is_archived: boolean
  created_at: string
  updated_at: string
}

export interface MedicationEntry {
  id?: number
  medication_name: string
  strength?: string | null
  dosage: string
  route?: string | null
  frequency: string
  duration: string
  quantity?: string | null
  instructions?: string | null
}

export interface PrescriptionAmendment {
  id: number
  amended_by_doctor_id: number
  previous_instructions: string | null
  amendment_reason: string
  amended_at: string
}

export interface Prescription {
  id: number
  prescription_code: string
  patient_id: number
  patient_name: string | null
  doctor_id: number
  doctor_name: string | null
  doctor_specialization: string | null
  doctor_qualifications: string | null
  hospital_id: number | null
  hospital_name: string | null
  appointment_id: number | null
  status: 'DRAFT' | 'ISSUED' | 'AMENDED'
  source: string
  verification_status: string
  clinical_instructions: string | null
  issued_at: string | null
  created_at: string
  updated_at: string
  medications: MedicationEntry[]
  amendments: PrescriptionAmendment[]
  disclaimer: string
}

export interface AuthorizedPatient {
  patient_id: number
  full_name: string
  city: string
  blood_group: string
  relationship_source: string
}

export interface Appointment {
  id: number
  appointment_code: string
  patient_id: number
  patient_name: string | null
  doctor_id: number
  doctor_name: string | null
  hospital_id: number
  hospital_name: string | null
  specialty: string
  scheduled_at: string
  status: 'REQUESTED' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW'
  reason: string | null
  cancellation_reason: string | null
  cancelled_at: string | null
  created_at: string
  updated_at: string
}

export interface TimelineEvent {
  event_id: string
  event_type: 'DOCUMENT' | 'PRESCRIPTION' | 'APPOINTMENT' | 'LEGACY_RECORD'
  title: string
  timestamp: string
  source: string
  verification_status: string
  status: string | null
  doctor_name: string | null
  hospital_name: string | null
  entity_id: number
  summary: string | null
}

export interface HealthVaultSummary {
  total_documents: number
  verified_healthcare_records: number
  patient_uploaded_documents: number
  issued_prescriptions: number
  upcoming_appointments: number
  past_appointments: number
  legacy_medical_records: number
  recent_activity: TimelineEvent[]
  disclaimer: string
}

export const DOCUMENT_CATEGORY_LABELS: Record<DocumentCategory, string> = {
  LABORATORY_REPORT: 'Laboratory Report',
  BLOOD_TEST_REPORT: 'Blood Test Report',
  RADIOLOGY_IMAGING: 'Radiology & Imaging',
  DISCHARGE_SUMMARY: 'Discharge Summary',
  PRESCRIPTION: 'Prescription',
  CONSULTATION_REPORT: 'Consultation Report',
  VACCINATION_RECORD: 'Vaccination Record',
  MEDICAL_CERTIFICATE: 'Medical Certificate',
  OTHER: 'Other Medical Document',
}

export function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

export const healthvaultService = {
  async getSummary(): Promise<HealthVaultSummary> {
    const res = await apiClient.get<ApiResponse<HealthVaultSummary>>('/healthvault/summary')
    return res.data.data
  },

  async listDocuments(params: {
    q?: string
    category?: string
    source?: string
    date_from?: string
    date_to?: string
    sort?: 'newest' | 'oldest'
    page?: number
    page_size?: number
  }): Promise<PaginatedResponse<HealthVaultDocument>> {
    const res = await apiClient.get<PaginatedResponse<HealthVaultDocument>>(
      '/healthvault/documents',
      { params },
    )
    return res.data
  },

  async uploadDocument(
    formData: FormData,
    onProgress?: (percent: number) => void,
    signal?: AbortSignal,
  ): Promise<HealthVaultDocument> {
    const res = await apiClient.post<ApiResponse<HealthVaultDocument>>(
      '/healthvault/documents',
      formData,
      {
        headers: { 'Content-Type': 'multipart/form-data' },
        signal,
        onUploadProgress: (evt) => {
          if (onProgress && evt.total) {
            onProgress(Math.round((evt.loaded / evt.total) * 100))
          }
        },
      },
    )
    return res.data.data
  },

  async downloadDocument(documentId: number, filename: string): Promise<void> {
    const res = await apiClient.get<Blob>(`/healthvault/documents/${documentId}/download`, {
      responseType: 'blob',
    })
    triggerBlobDownload(res.data, filename)
  },

  async downloadDocumentSummaryPdf(documentId: number): Promise<void> {
    const res = await apiClient.get<Blob>(`/healthvault/documents/${documentId}/summary-pdf`, {
      responseType: 'blob',
    })
    triggerBlobDownload(res.data, `healthvault-document-${documentId}-summary.pdf`)
  },

  async deleteDocument(documentId: number): Promise<void> {
    await apiClient.delete(`/healthvault/documents/${documentId}`)
  },

  async listMyPrescriptions(page = 1, page_size = 20): Promise<PaginatedResponse<Prescription>> {
    const res = await apiClient.get<PaginatedResponse<Prescription>>('/prescriptions/me', {
      params: { page, page_size },
    })
    return res.data
  },

  async downloadPrescriptionPdf(prescriptionId: number, code: string): Promise<void> {
    const res = await apiClient.get<Blob>(`/prescriptions/${prescriptionId}/pdf`, {
      responseType: 'blob',
    })
    triggerBlobDownload(res.data, `${code}.pdf`)
  },

  async listAuthorizedPatients(): Promise<AuthorizedPatient[]> {
    const res = await apiClient.get<ApiResponse<AuthorizedPatient[]>>('/prescriptions/patients')
    return res.data.data
  },

  async createPrescription(payload: {
    patient_id: number
    appointment_id?: number
    clinical_instructions?: string
    medications: MedicationEntry[]
    issue_immediately: boolean
  }): Promise<Prescription> {
    const res = await apiClient.post<ApiResponse<Prescription>>('/prescriptions', payload)
    return res.data.data
  },

  async issuePrescription(prescriptionId: number): Promise<Prescription> {
    const res = await apiClient.post<ApiResponse<Prescription>>(
      `/prescriptions/${prescriptionId}/issue`,
    )
    return res.data.data
  },

  async listMyAppointments(page = 1, page_size = 20): Promise<PaginatedResponse<Appointment>> {
    const res = await apiClient.get<PaginatedResponse<Appointment>>('/appointments/me', {
      params: { page, page_size },
    })
    return res.data
  },

  async createAppointment(payload: {
    doctor_id: number
    scheduled_at: string
    reason?: string
  }): Promise<Appointment> {
    const res = await apiClient.post<ApiResponse<Appointment>>('/appointments', payload)
    return res.data.data
  },

  async cancelAppointment(appointmentId: number, cancellation_reason?: string): Promise<Appointment> {
    const res = await apiClient.post<ApiResponse<Appointment>>(
      `/appointments/${appointmentId}/cancel`,
      cancellation_reason ? { cancellation_reason } : {},
    )
    return res.data.data
  },

  async getTimeline(params: {
    event_type?: string
    page?: number
    page_size?: number
  }): Promise<PaginatedResponse<TimelineEvent>> {
    const res = await apiClient.get<PaginatedResponse<TimelineEvent>>('/healthvault/timeline', {
      params,
    })
    return res.data
  },
}
