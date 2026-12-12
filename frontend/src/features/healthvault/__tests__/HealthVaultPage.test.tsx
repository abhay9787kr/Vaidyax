import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { HealthVaultPage } from '@/features/healthvault/HealthVaultPage'
import { healthvaultService } from '@/services/healthvault.service'

function renderHealthVault() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <HealthVaultPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('HealthVaultPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('renders overview metrics, documents, prescriptions, appointments, timeline, and upload validation', async () => {
    vi.spyOn(healthvaultService, 'getSummary').mockResolvedValue({
      total_documents: 2,
      verified_healthcare_records: 3,
      patient_uploaded_documents: 2,
      issued_prescriptions: 1,
      upcoming_appointments: 1,
      past_appointments: 0,
      legacy_medical_records: 2,
      recent_activity: [
        {
          event_id: 'rx-1',
          event_type: 'PRESCRIPTION',
          title: 'Prescription RX-1234',
          timestamp: '2026-12-12T10:00:00Z',
          source: 'DOCTOR_ISSUED',
          verification_status: 'VERIFIED_HEALTHCARE_RECORD',
          status: 'ISSUED',
          doctor_name: 'Dr. Demo',
          hospital_name: 'Kalinga Care',
          entity_id: 1,
          summary: 'Amoxicillin',
        },
      ],
      disclaimer: 'Synthetic demo',
    })

    vi.spyOn(healthvaultService, 'listDocuments').mockResolvedValue({
      success: true,
      message: 'OK',
      data: [
        {
          id: 10,
          patient_id: 1,
          title: 'CBC Panel 2026',
          category: 'BLOOD_TEST_REPORT',
          description: 'CBC panel',
          original_filename: 'cbc.pdf',
          mime_type: 'application/pdf',
          file_size: 2048,
          sha256_checksum: 'abc123',
          source: 'PATIENT_UPLOADED',
          verification_status: 'UNVERIFIED_PATIENT_UPLOAD',
          hospital_id: null,
          hospital_name: null,
          doctor_id: null,
          doctor_name: null,
          appointment_id: null,
          record_date: '2026-12-12',
          is_archived: false,
          created_at: '2026-12-12T10:00:00Z',
          updated_at: '2026-12-12T10:00:00Z',
        },
      ],
      pagination: { page: 1, page_size: 12, total_items: 1, total_pages: 1 },
    })

    vi.spyOn(healthvaultService, 'listMyPrescriptions').mockResolvedValue({
      success: true,
      message: 'OK',
      data: [
        {
          id: 1,
          prescription_code: 'RX-DEMO1',
          patient_id: 1,
          patient_name: 'Patient Demo',
          doctor_id: 1,
          doctor_name: 'Dr. Demo',
          doctor_specialization: 'Cardiology',
          doctor_qualifications: 'MD',
          hospital_id: 1,
          hospital_name: 'Kalinga Care',
          appointment_id: null,
          status: 'ISSUED',
          source: 'DOCTOR_ISSUED',
          verification_status: 'VERIFIED_HEALTHCARE_RECORD',
          clinical_instructions: 'Take after meals',
          issued_at: '2026-12-12T10:00:00Z',
          created_at: '2026-12-12T10:00:00Z',
          updated_at: '2026-12-12T10:00:00Z',
          medications: [
            {
              id: 1,
              medication_name: 'Atorvastatin',
              strength: '10 mg',
              dosage: '1 tab',
              frequency: 'Nightly',
              duration: '30 days',
            },
          ],
          amendments: [],
          disclaimer: 'Synthetic demo',
        },
      ],
      pagination: { page: 1, page_size: 12, total_items: 1, total_pages: 1 },
    })

    vi.spyOn(healthvaultService, 'listMyAppointments').mockResolvedValue({
      success: true,
      message: 'OK',
      data: [],
      pagination: { page: 1, page_size: 12, total_items: 0, total_pages: 1 },
    })

    vi.spyOn(healthvaultService, 'getTimeline').mockResolvedValue({
      success: true,
      message: 'OK',
      data: [
        {
          event_id: 'doc-10',
          event_type: 'DOCUMENT',
          title: 'CBC Panel 2026',
          timestamp: '2026-12-12T10:00:00Z',
          source: 'PATIENT_UPLOADED',
          verification_status: 'UNVERIFIED_PATIENT_UPLOAD',
          status: 'BLOOD_TEST_REPORT',
          doctor_name: null,
          hospital_name: null,
          entity_id: 10,
          summary: 'cbc.pdf',
        },
      ],
      pagination: { page: 1, page_size: 15, total_items: 1, total_pages: 1 },
    })

    const downloadSpy = vi.spyOn(healthvaultService, 'downloadDocument').mockResolvedValue()

    renderHealthVault()

    // Overview
    expect(await screen.findByText('VaidyaX HealthVault')).toBeInTheDocument()
    expect(await screen.findByText('Prescription RX-1234')).toBeInTheDocument()

    // Documents tab
    fireEvent.click(screen.getByRole('tab', { name: 'Documents' }))
    expect(await screen.findByText('CBC Panel 2026')).toBeInTheDocument()
    expect(screen.getAllByText('Patient Uploaded (Unverified)').length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: /Download/i }))
    await waitFor(() => {
      expect(downloadSpy).toHaveBeenCalledWith(10, 'cbc.pdf')
    })

    // Prescriptions tab
    fireEvent.click(screen.getByRole('tab', { name: 'Prescriptions' }))
    expect(await screen.findByText('RX-DEMO1')).toBeInTheDocument()
    expect(screen.getByText(/Atorvastatin/i)).toBeInTheDocument()

    // Appointments empty state
    fireEvent.click(screen.getByRole('tab', { name: 'Appointments' }))
    expect(await screen.findByText(/No doctor appointments yet/i)).toBeInTheDocument()

    // Timeline tab
    fireEvent.click(screen.getByRole('tab', { name: 'Timeline' }))
    expect(await screen.findByText('CBC Panel 2026')).toBeInTheDocument()

    // Upload tab validation
    fireEvent.click(screen.getByRole('tab', { name: 'Upload Document' }))
    fireEvent.submit(
      screen.getByRole('button', { name: /Upload to HealthVault/i }).closest('form')!,
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(/Please select a PDF/i)
  })
})
