import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, Download, FilePlus2, Pill, Plus, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'

import {
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  SyntheticNotice,
} from '@/components/feedback/StateFeedback'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { InputField, SelectField, TextareaField } from '@/components/ui/FormFields'
import { extractApiErrorMessage } from '@/lib/api-client'
import { healthvaultService, type MedicationEntry } from '@/services/healthvault.service'
import { formatDateTime } from '@/utils/format'

const EMPTY_MED: MedicationEntry = {
  medication_name: '',
  strength: '',
  dosage: '1 tablet',
  route: 'Oral',
  frequency: 'Twice daily',
  duration: '5 days',
  quantity: '10',
  instructions: '',
}

export function DoctorPrescriptionsPage() {
  const queryClient = useQueryClient()
  const [patientId, setPatientId] = useState('')
  const [clinicalInstructions, setClinicalInstructions] = useState('')
  const [medications, setMedications] = useState<MedicationEntry[]>([{ ...EMPTY_MED }])
  const [issueNow, setIssueNow] = useState(true)
  const [formError, setFormError] = useState<string | null>(null)
  const [formSuccess, setFormSuccess] = useState<string | null>(null)

  const patientsQuery = useQuery({
    queryKey: ['doctor', 'authorized-patients'],
    queryFn: () => healthvaultService.listAuthorizedPatients(),
  })

  const rxQuery = useQuery({
    queryKey: ['doctor', 'prescriptions'],
    queryFn: () => healthvaultService.listMyPrescriptions(1, 20),
  })

  const createMutation = useMutation({
    mutationFn: () =>
      healthvaultService.createPrescription({
        patient_id: Number(patientId),
        clinical_instructions: clinicalInstructions || undefined,
        medications,
        issue_immediately: issueNow,
      }),
    onSuccess: (rx) => {
      setFormError(null)
      setFormSuccess(`Prescription ${rx.prescription_code} saved (${rx.status}).`)
      setClinicalInstructions('')
      setMedications([{ ...EMPTY_MED }])
      void queryClient.invalidateQueries({ queryKey: ['doctor', 'prescriptions'] })
    },
    onError: (err) => {
      setFormError(extractApiErrorMessage(err))
    },
  })

  const issueMutation = useMutation({
    mutationFn: (id: number) => healthvaultService.issuePrescription(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['doctor', 'prescriptions'] })
    },
  })

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    setFormError(null)
    setFormSuccess(null)
    if (!patientId) {
      setFormError('Please select an authorized patient.')
      return
    }
    if (medications.some((m) => !m.medication_name.trim() || !m.dosage.trim())) {
      setFormError('Each medication entry requires a name and dosage.')
      return
    }
    createMutation.mutate()
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2 text-teal-700">
          <Pill className="h-5 w-5" aria-hidden="true" />
          <span className="text-xs font-semibold uppercase tracking-wider">
            Doctor Prescription Workflow
          </span>
        </div>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">Digital Prescriptions</h1>
        <p className="mt-1 text-sm text-slate-600">
          Create and issue synthetic demonstration prescriptions for patients who have an active
          consent grant or appointment with you.
        </p>
      </div>

      <SyntheticNotice text="Doctor-issued prescriptions in this prototype use synthetic patient data and do not represent real clinical prescribing." />

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="p-5 lg:col-span-6">
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <FilePlus2 className="h-4 w-4 text-teal-700" aria-hidden="true" />
            Create Prescription
          </h2>

          {patientsQuery.isLoading ? (
            <LoadingSkeleton rows={3} />
          ) : patientsQuery.data && patientsQuery.data.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                title="No authorized patients"
                description="Patients appear here once they grant you record consent or schedule an appointment with you."
              />
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <SelectField
                id="rx-patient"
                label="Authorized Patient"
                value={patientId}
                onChange={(e) => setPatientId(e.target.value)}
              >
                <option value="">Select patient...</option>
                {patientsQuery.data?.map((p) => (
                  <option key={p.patient_id} value={p.patient_id}>
                    {p.full_name} ({p.city}) — {p.relationship_source}
                  </option>
                ))}
              </SelectField>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-700">Medications</span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setMedications((prev) => [...prev, { ...EMPTY_MED }])}
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Add Medication
                  </Button>
                </div>

                {medications.map((med, idx) => (
                  <div
                    key={idx}
                    className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3"
                  >
                    <div className="grid gap-2 sm:grid-cols-2">
                      <InputField
                        id={`med-name-${idx}`}
                        label="Medication Name"
                        required
                        value={med.medication_name}
                        onChange={(e) =>
                          setMedications((prev) =>
                            prev.map((m, i) =>
                              i === idx ? { ...m, medication_name: e.target.value } : m,
                            ),
                          )
                        }
                      />
                      <InputField
                        id={`med-strength-${idx}`}
                        label="Strength"
                        placeholder="e.g. 500 mg"
                        value={med.strength ?? ''}
                        onChange={(e) =>
                          setMedications((prev) =>
                            prev.map((m, i) => (i === idx ? { ...m, strength: e.target.value } : m)),
                          )
                        }
                      />
                      <InputField
                        id={`med-dosage-${idx}`}
                        label="Dosage"
                        required
                        value={med.dosage}
                        onChange={(e) =>
                          setMedications((prev) =>
                            prev.map((m, i) => (i === idx ? { ...m, dosage: e.target.value } : m)),
                          )
                        }
                      />
                      <InputField
                        id={`med-freq-${idx}`}
                        label="Frequency"
                        required
                        value={med.frequency}
                        onChange={(e) =>
                          setMedications((prev) =>
                            prev.map((m, i) =>
                              i === idx ? { ...m, frequency: e.target.value } : m,
                            ),
                          )
                        }
                      />
                      <InputField
                        id={`med-dur-${idx}`}
                        label="Duration"
                        required
                        value={med.duration}
                        onChange={(e) =>
                          setMedications((prev) =>
                            prev.map((m, i) => (i === idx ? { ...m, duration: e.target.value } : m)),
                          )
                        }
                      />
                      <InputField
                        id={`med-notes-${idx}`}
                        label="Instructions"
                        value={med.instructions ?? ''}
                        onChange={(e) =>
                          setMedications((prev) =>
                            prev.map((m, i) =>
                              i === idx ? { ...m, instructions: e.target.value } : m,
                            ),
                          )
                        }
                      />
                    </div>
                    {medications.length > 1 ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="border-red-200 text-red-700"
                        onClick={() =>
                          setMedications((prev) => prev.filter((_, i) => i !== idx))
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Remove
                      </Button>
                    ) : null}
                  </div>
                ))}
              </div>

              <TextareaField
                id="rx-instructions"
                label="Clinical Instructions"
                rows={2}
                value={clinicalInstructions}
                onChange={(e) => setClinicalInstructions(e.target.value)}
              />

              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={issueNow}
                  onChange={(e) => setIssueNow(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-teal-700"
                />
                <span>Issue immediately to patient&apos;s HealthVault</span>
              </label>

              {formError ? (
                <p role="alert" className="rounded-lg bg-red-50 p-2.5 text-xs text-red-700">
                  {formError}
                </p>
              ) : null}
              {formSuccess ? (
                <p
                  role="status"
                  className="flex items-center gap-1.5 rounded-lg bg-emerald-50 p-2.5 text-xs text-emerald-800"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{formSuccess}</span>
                </p>
              ) : null}

              <Button type="submit" className="w-full" isLoading={createMutation.isPending}>
                {issueNow ? 'Review & Issue Prescription' : 'Save as Draft'}
              </Button>
            </form>
          )}
        </Card>

        <div className="space-y-4 lg:col-span-6">
          <h2 className="text-base font-semibold text-slate-900">Previously Created Prescriptions</h2>
          {rxQuery.isLoading ? (
            <LoadingSkeleton rows={3} />
          ) : rxQuery.isError ? (
            <ErrorState
              message={extractApiErrorMessage(rxQuery.error)}
              onRetry={() => void rxQuery.refetch()}
            />
          ) : rxQuery.data && rxQuery.data.data.length === 0 ? (
            <EmptyState
              title="No prescriptions created yet"
              description="Issued prescriptions will appear here."
            />
          ) : (
            rxQuery.data?.data.map((rx) => (
              <Card key={rx.id} className="space-y-2 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-teal-700">{rx.prescription_code}</p>
                    <p className="text-sm font-semibold text-slate-900">
                      {rx.patient_name ?? `Patient #${rx.patient_id}`}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Created: {formatDateTime(rx.created_at)}
                    </p>
                  </div>
                  <Badge tone={rx.status === 'DRAFT' ? 'amber' : 'emerald'}>{rx.status}</Badge>
                </div>
                <div className="flex flex-wrap gap-2 pt-2">
                  {rx.status === 'DRAFT' ? (
                    <Button
                      size="sm"
                      isLoading={issueMutation.isPending}
                      onClick={() => issueMutation.mutate(rx.id)}
                    >
                      Issue Now
                    </Button>
                  ) : null}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      void healthvaultService.downloadPrescriptionPdf(rx.id, rx.prescription_code)
                    }
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Download PDF
                  </Button>
                </div>
              </Card>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
