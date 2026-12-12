import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, ShieldCheck, ShieldOff } from 'lucide-react'
import { useState, type FormEvent } from 'react'

import {
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  PaginationControls,
} from '@/components/feedback/StateFeedback'
import { Badge, consentStatusTone } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { InputField, SelectField } from '@/components/ui/FormFields'
import { Modal } from '@/components/ui/Modal'
import { extractApiErrorMessage } from '@/lib/api-client'
import { consentService, type CreateConsentPayload } from '@/services/consent.service'
import { recordsService } from '@/services/records.service'
import type { ConsentGrant } from '@/types/api'
import { formatDateTime } from '@/utils/format'

export function ConsentsPage() {
  const queryClient = useQueryClient()
  const [page, setPage] = useState(1)
  const [grantOpen, setGrantOpen] = useState(false)
  const [revokeTarget, setRevokeTarget] = useState<ConsentGrant | null>(null)
  const [formError, setFormError] = useState<string | null>(null)

  const [recordId, setRecordId] = useState<number>(0)
  const [recipientUserId, setRecipientUserId] = useState('501')
  const [purpose, setPurpose] = useState('Specialist consultation')
  const [expiresInDays, setExpiresInDays] = useState('14')

  const consentsQuery = useQuery({
    queryKey: ['consents', 'list', page],
    queryFn: () => consentService.list(page, 20),
  })

  const recordsQuery = useQuery({
    queryKey: ['records', 'for-consent'],
    queryFn: () => recordsService.list(1, 50),
  })

  const createMutation = useMutation({
    mutationFn: (payload: CreateConsentPayload) => consentService.create(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['consents'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      setGrantOpen(false)
      setFormError(null)
    },
    onError: (err) => setFormError(extractApiErrorMessage(err)),
  })

  const revokeMutation = useMutation({
    mutationFn: (consentId: number) => consentService.revoke(consentId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['consents'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      setRevokeTarget(null)
    },
  })

  const handleGrantSubmit = (e: FormEvent) => {
    e.preventDefault()
    const chosenRecordId = recordId || recordsQuery.data?.data[0]?.id || 0
    if (!chosenRecordId) {
      setFormError('Please select a medical record to share.')
      return
    }
    const uid = Number(recipientUserId)
    const days = Number(expiresInDays)
    if (!Number.isInteger(uid) || uid < 1) {
      setFormError('Recipient User ID must be a positive integer (e.g. 501 for demo doctor).')
      return
    }
    if (!Number.isInteger(days) || days < 1 || days > 365) {
      setFormError('Expiry must be between 1 and 365 days.')
      return
    }
    setFormError(null)
    createMutation.mutate({
      record_id: chosenRecordId,
      granted_to_user_id: uid,
      purpose,
      expires_in_days: days,
    })
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Consent Management</h1>
          <p className="mt-1 text-sm text-slate-600">
            Control which clinicians can view your medical records, for what purpose, and until
            when.
          </p>
        </div>

        <Button onClick={() => setGrantOpen(true)}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Grant Access
        </Button>
      </div>

      {consentsQuery.isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : consentsQuery.isError ? (
        <ErrorState
          message={extractApiErrorMessage(consentsQuery.error)}
          onRetry={() => void consentsQuery.refetch()}
        />
      ) : consentsQuery.data && consentsQuery.data.data.length === 0 ? (
        <EmptyState
          title="No consent grants yet"
          description="You have not shared any medical records. Grant explicit time-bound access when needed."
        />
      ) : consentsQuery.data ? (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            {consentsQuery.data.data.map((cg) => (
              <Card key={cg.id} className="flex flex-col justify-between p-5">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="h-4 w-4 text-teal-700" aria-hidden="true" />
                      <h2 className="text-sm font-semibold text-slate-900">
                        Record #{cg.record_id} → User #{cg.granted_to_user_id}
                      </h2>
                    </div>
                    <Badge tone={consentStatusTone(cg.consent_status)}>{cg.consent_status}</Badge>
                  </div>
                  <p className="text-xs text-slate-700">
                    <strong className="text-slate-900">Purpose:</strong> {cg.purpose}
                  </p>
                  <div className="space-y-0.5 text-xs text-slate-500">
                    <p>Granted: {formatDateTime(cg.granted_at)}</p>
                    <p>Expires: {formatDateTime(cg.expires_at)}</p>
                    {cg.revoked_at ? <p>Revoked: {formatDateTime(cg.revoked_at)}</p> : null}
                  </div>
                </div>

                {cg.consent_status === 'Active' ? (
                  <div className="mt-4 border-t border-slate-100 pt-3">
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full border-red-200 text-red-700 hover:bg-red-50"
                      onClick={() => setRevokeTarget(cg)}
                    >
                      <ShieldOff className="h-4 w-4" aria-hidden="true" />
                      Revoke Consent
                    </Button>
                  </div>
                ) : null}
              </Card>
            ))}
          </div>

          <PaginationControls
            pagination={consentsQuery.data.pagination}
            onPageChange={(next) => setPage(next)}
          />
        </div>
      ) : null}

      <Modal
        open={grantOpen}
        onClose={() => setGrantOpen(false)}
        title="Grant Record Access"
        subtitle="Explicit, time-bound consent enforced by the backend."
      >
        <form onSubmit={handleGrantSubmit} className="space-y-4">
          {formError ? (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {formError}
            </p>
          ) : null}

          <SelectField
            id="consent-record"
            label="Medical Record"
            value={String(recordId || recordsQuery.data?.data[0]?.id || '')}
            onChange={(e) => setRecordId(Number(e.target.value))}
          >
            {recordsQuery.data?.data.map((r) => (
              <option key={r.id} value={r.id}>
                #{r.id} — {r.title} ({r.record_type})
              </option>
            ))}
          </SelectField>

          <InputField
            id="consent-user"
            label="Recipient User ID"
            type="number"
            hint="Demo doctor user IDs start at 501 (e.g., 501 for doctor.501@demo.vaidyax.in)."
            value={recipientUserId}
            onChange={(e) => setRecipientUserId(e.target.value)}
          />

          <InputField
            id="consent-purpose"
            label="Purpose of Access"
            value={purpose}
            onChange={(e) => setPurpose(e.target.value)}
          />

          <InputField
            id="consent-days"
            label="Expires in (days)"
            type="number"
            min={1}
            max={365}
            value={expiresInDays}
            onChange={(e) => setExpiresInDays(e.target.value)}
          />

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setGrantOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={createMutation.isPending}>
              Grant Consent
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={revokeTarget !== null}
        onClose={() => setRevokeTarget(null)}
        title="Confirm Consent Revocation"
      >
        <p className="text-sm text-slate-600">
          Revoking consent for <strong>Record #{revokeTarget?.record_id}</strong> will immediately
          block access for <strong>User #{revokeTarget?.granted_to_user_id}</strong>.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setRevokeTarget(null)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            isLoading={revokeMutation.isPending}
            onClick={() => revokeTarget && revokeMutation.mutate(revokeTarget.id)}
          >
            Revoke Now
          </Button>
        </div>
      </Modal>
    </div>
  )
}
