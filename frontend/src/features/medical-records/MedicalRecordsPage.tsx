import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FileText, Plus, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'

import {
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  PaginationControls,
} from '@/components/feedback/StateFeedback'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { InputField, SelectField, TextareaField } from '@/components/ui/FormFields'
import { Modal } from '@/components/ui/Modal'
import { extractApiErrorMessage } from '@/lib/api-client'
import { recordsService, type CreateRecordPayload } from '@/services/records.service'
import type { MedicalRecord } from '@/types/api'
import { formatDate } from '@/utils/format'

const RECORD_TYPES: CreateRecordPayload['record_type'][] = [
  'Prescription',
  'Laboratory Report',
  'Diagnostic Report',
  'Discharge Summary',
  'Consultation Note',
  'Vaccination Record',
]

export function MedicalRecordsPage() {
  const queryClient = useQueryClient()
  const [page, setPage] = useState(1)
  const [typeFilter, setTypeFilter] = useState('')
  const [selectedRecord, setSelectedRecord] = useState<MedicalRecord | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<MedicalRecord | null>(null)

  const [formState, setFormState] = useState<CreateRecordPayload>({
    record_type: 'Prescription',
    title: '',
    description: '',
    record_date: '2026-12-12',
    document_reference: 'synthetic://records/patient-demo.pdf',
  })
  const [formError, setFormError] = useState<string | null>(null)

  const recordsQuery = useQuery({
    queryKey: ['records', 'list', page],
    queryFn: () => recordsService.list(page, 20),
  })

  const createMutation = useMutation({
    mutationFn: (payload: CreateRecordPayload) => recordsService.create(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['records'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      setCreateOpen(false)
      setFormState({
        record_type: 'Prescription',
        title: '',
        description: '',
        record_date: '2026-12-12',
        document_reference: 'synthetic://records/patient-demo.pdf',
      })
      setFormError(null)
    },
    onError: (err) => setFormError(extractApiErrorMessage(err)),
  })

  const deleteMutation = useMutation({
    mutationFn: (recordId: number) => recordsService.remove(recordId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['records'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      setDeleteTarget(null)
    },
  })

  const handleCreateSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (formState.title.trim().length < 3) {
      setFormError('Title must be at least 3 characters.')
      return
    }
    if (formState.description.trim().length < 5) {
      setFormError('Description must be at least 5 characters.')
      return
    }
    setFormError(null)
    createMutation.mutate(formState)
  }

  const filteredRecords =
    recordsQuery.data?.data.filter((r) => !typeFilter || r.record_type === typeFilter) ?? []

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Medical Records</h1>
          <p className="mt-1 text-sm text-slate-600">
            Your synthetic demonstration records. Document references display metadata only.
          </p>
        </div>

        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add Demo Record
        </Button>
      </div>

      <Card className="p-4">
        <div className="max-w-xs">
          <SelectField
            id="record-type-filter"
            label="Filter by Record Type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
          >
            <option value="">All types</option>
            {RECORD_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </SelectField>
        </div>
      </Card>

      {recordsQuery.isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : recordsQuery.isError ? (
        <ErrorState
          message={extractApiErrorMessage(recordsQuery.error)}
          onRetry={() => void recordsQuery.refetch()}
        />
      ) : filteredRecords.length === 0 ? (
        <EmptyState
          title="No medical records found"
          description="Add a synthetic demonstration record or clear the record type filter."
        />
      ) : (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            {filteredRecords.map((rec) => (
              <Card key={rec.id} className="flex flex-col justify-between p-5">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <FileText className="h-4 w-4 text-teal-700" aria-hidden="true" />
                      <h2 className="text-sm font-semibold text-slate-900">{rec.title}</h2>
                    </div>
                    <Badge tone="teal">{rec.record_type}</Badge>
                  </div>
                  <p className="text-xs text-slate-500">
                    Record #{rec.id} · Date: {formatDate(rec.record_date)}
                  </p>
                  <p className="line-clamp-2 text-xs leading-5 text-slate-600">
                    {rec.description}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <Button variant="outline" size="sm" onClick={() => setSelectedRecord(rec)}>
                    View Metadata
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-red-600 hover:bg-red-50"
                    onClick={() => setDeleteTarget(rec)}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    Delete
                  </Button>
                </div>
              </Card>
            ))}
          </div>

          {recordsQuery.data ? (
            <PaginationControls
              pagination={recordsQuery.data.pagination}
              onPageChange={(next) => setPage(next)}
            />
          ) : null}
        </div>
      )}

      <Modal
        open={selectedRecord !== null}
        onClose={() => setSelectedRecord(null)}
        title={selectedRecord?.title ?? 'Record Details'}
        subtitle={
          selectedRecord ? `${selectedRecord.record_type} · Record #${selectedRecord.id}` : undefined
        }
      >
        {selectedRecord ? (
          <div className="space-y-4 text-sm text-slate-700">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs space-y-1.5">
              <p>
                <strong className="text-slate-900">Date:</strong>{' '}
                {formatDate(selectedRecord.record_date)}
              </p>
              <p>
                <strong className="text-slate-900">Hospital ID:</strong>{' '}
                {selectedRecord.hospital_id ?? 'Patient-uploaded'}
              </p>
              <p>
                <strong className="text-slate-900">Doctor ID:</strong>{' '}
                {selectedRecord.doctor_id ?? 'Not assigned'}
              </p>
              <p>
                <strong className="text-slate-900">Document Reference (Metadata Only):</strong>{' '}
                <code className="rounded bg-slate-200/70 px-1.5 py-0.5 text-[11px]">
                  {selectedRecord.document_reference}
                </code>
              </p>
            </div>
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Description
              </h3>
              <p className="mt-1 text-sm leading-6 text-slate-700">{selectedRecord.description}</p>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Add Synthetic Demonstration Record"
        subtitle="Creates a demo record owned by your patient account."
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          {formError ? (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {formError}
            </p>
          ) : null}

          <SelectField
            id="new-rec-type"
            label="Record Type"
            value={formState.record_type}
            onChange={(e) =>
              setFormState((prev) => ({
                ...prev,
                record_type: e.target.value as CreateRecordPayload['record_type'],
              }))
            }
          >
            {RECORD_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </SelectField>

          <InputField
            id="new-rec-title"
            label="Title"
            placeholder="e.g. Annual Blood Panel (Demo)"
            value={formState.title}
            onChange={(e) => setFormState((prev) => ({ ...prev, title: e.target.value }))}
          />

          <InputField
            id="new-rec-date"
            label="Record Date"
            type="date"
            value={formState.record_date}
            onChange={(e) => setFormState((prev) => ({ ...prev, record_date: e.target.value }))}
          />

          <TextareaField
            id="new-rec-desc"
            label="Description"
            rows={3}
            placeholder="Synthetic clinical note or summary..."
            value={formState.description}
            onChange={(e) => setFormState((prev) => ({ ...prev, description: e.target.value }))}
          />

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={createMutation.isPending}>
              Save Demo Record
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Delete Medical Record"
      >
        <p className="text-sm text-slate-600">
          Are you sure you want to delete <strong>{deleteTarget?.title}</strong>? Any associated
          consent grants for this record will also be removed.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setDeleteTarget(null)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            isLoading={deleteMutation.isPending}
            onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
          >
            Confirm Delete
          </Button>
        </div>
      </Modal>
    </div>
  )
}
