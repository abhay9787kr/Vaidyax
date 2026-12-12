import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AssistantPage } from '@/features/ai-assistant/AssistantPage'
import { LanguageProvider } from '@/features/i18n/LanguageContext'
import { UniversalLanguageSwitcher } from '@/features/i18n/UniversalLanguageSwitcher'
import { assistantService } from '@/services/assistant.service'
import type { AssistantChatResponse } from '@/types/api'

vi.mock('@/features/map/components/HospitalMap', () => ({
  HospitalMap: () => <div data-testid="mock-hospital-map" />,
}))

function renderAssistant() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <LanguageProvider>
        <MemoryRouter>
          <UniversalLanguageSwitcher />
          <AssistantPage />
        </MemoryRouter>
      </LanguageProvider>
    </QueryClientProvider>,
  )
}

describe('AssistantPage', () => {
  beforeEach(() => {
    window.localStorage.clear()
    vi.restoreAllMocks()
  })

  it('renders empty state, switches language, submits message, and displays hospital/doctor results', async () => {
    const mockResponse: AssistantChatResponse = {
      reply: 'Found 1 simulated hospital and 1 cardiologist in Bhubaneswar.',
      language: 'hi',
      intent: 'FIND_ICU_BEDS',
      conversation_id: 'conv-123',
      urgency: 'normal',
      results: [
        {
          result_type: 'hospital',
          id: 1,
          hospital_name: 'Kalinga Care Hospital (Demo)',
          hospital_type: 'Private',
          address: 'Plot 12, Patia',
          locality: 'Patia',
          city: 'Bhubaneswar',
          district: 'Khordha',
          phone: '+916742300001',
          emergency_available: true,
          distance_km: 3.4,
          bed_summary: 'ICU: 4/12 (Available)',
        },
        {
          result_type: 'doctor',
          id: 10,
          full_name: 'Dr. A. Panda',
          specialization: 'Cardiology',
          qualifications: 'MBBS, MD, DM',
          experience_years: 12,
          hospital_id: 1,
          hospital_name: 'Kalinga Care Hospital (Demo)',
          hospital_city: 'Bhubaneswar',
          consultation_type: 'Both',
          languages: 'Odia, Hindi, English',
          consultation_fee: 500,
        },
      ],
      actions: [
        { type: 'OPEN_EMERGENCY_DISCOVERY', label: 'Open Emergency Map' },
        // Invalid action should be ignored by the frontend validator
        { type: 'OPEN_HOSPITAL', label: 'View Hospital', target_id: 1 },
      ],
      data_disclaimer: 'Simulated demonstration data only.',
    }

    const chatSpy = vi.spyOn(assistantService, 'chat').mockResolvedValueOnce(mockResponse)

    renderAssistant()

    expect(screen.getByText(/AI Healthcare Navigation/i)).toBeInTheDocument()
    expect(screen.getByText(/Suggested questions/i)).toBeInTheDocument()

    // Switch language to Hindi via universal taskbar switcher
    fireEvent.click(screen.getByRole('button', { name: /Change application language/i }))
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'हिन्दी' }))
    expect(screen.getByText('भुवनेश्वर के पास अस्पताल खोजें।')).toBeInTheDocument()

    // Submit message
    const input = screen.getByLabelText(/Message VaidyaX Assistant/i)
    fireEvent.change(input, { target: { value: 'भुवनेश्वर में ICU बेड वाले अस्पताल दिखाएं' } })
    fireEvent.click(screen.getByRole('button', { name: /Send/i }))

    await waitFor(() => {
      expect(chatSpy).toHaveBeenCalledWith({
        message: 'भुवनेश्वर में ICU बेड वाले अस्पताल दिखाएं',
        language: 'hi',
        conversation_id: undefined,
      })
    })

    expect(
      await screen.findByText('Found 1 simulated hospital and 1 cardiologist in Bhubaneswar.'),
    ).toBeInTheDocument()
    expect(screen.getAllByText('Kalinga Care Hospital (Demo)').length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText('Dr. A. Panda')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open Emergency Map' })).toHaveAttribute(
      'href',
      '/patient/emergency',
    )
  })

  it('displays error state with manual fallback when assistant API fails', async () => {
    vi.spyOn(assistantService, 'chat').mockRejectedValueOnce(new Error('AI assistant unavailable'))

    renderAssistant()

    const input = screen.getByLabelText(/Message VaidyaX Assistant/i)
    fireEvent.change(input, { target: { value: 'Find hospitals in Cuttack' } })
    fireEvent.click(screen.getByRole('button', { name: /Send/i }))

    expect(await screen.findByText(/Assistant request could not be completed/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Manual Hospital Search/i })).toHaveAttribute(
      'href',
      '/patient/emergency',
    )
  })
})
