from datetime import date
from typing import List, Optional

from fastapi import APIRouter, Depends, File, Form, Query, Response, UploadFile, status
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user, require_roles
from app.core.storage.validation import sanitize_filename
from app.database.session import get_db
from app.models.user import User
from app.modules.healthvault.schemas import (
    HEALTHVAULT_DISCLAIMER,
    AppointmentCancelRequest,
    AppointmentCreateRequest,
    AppointmentOut,
    AuthorizedPatientOut,
    DocumentCategory,
    DocumentSource,
    HealthVaultDocumentOut,
    HealthVaultDocumentUpdate,
    HealthVaultSummaryOut,
    PrescriptionAmendRequest,
    PrescriptionCreateRequest,
    PrescriptionOut,
    TimelineEventOut,
)
from app.modules.healthvault.service import HealthVaultService
from app.schemas.common import ApiResponse, PaginatedResponse, PaginationMeta

router = APIRouter(tags=["HealthVault, Prescriptions & Appointments"])


# ----------------------------------------------------------------------
# HealthVault Documents, Summary & Timeline
# ----------------------------------------------------------------------
@router.get(
    "/healthvault/summary",
    response_model=ApiResponse[HealthVaultSummaryOut],
    summary="Get HealthVault overview summary for the authenticated patient",
)
def get_healthvault_summary(
    current_user: User = Depends(require_roles("patient")),
    db: Session = Depends(get_db),
) -> ApiResponse[HealthVaultSummaryOut]:
    summary = HealthVaultService(db).get_summary(current_user)
    return ApiResponse(message=HEALTHVAULT_DISCLAIMER, data=summary)


@router.get(
    "/healthvault/timeline",
    response_model=PaginatedResponse[TimelineEventOut],
    summary="Get chronological medical timeline for the authenticated patient",
)
def get_healthvault_timeline(
    event_type: Optional[str] = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(require_roles("patient")),
    db: Session = Depends(get_db),
) -> PaginatedResponse[TimelineEventOut]:
    items, total = HealthVaultService(db).get_timeline(
        current_user, event_type=event_type, page=page, page_size=page_size
    )
    return PaginatedResponse(
        data=items,
        pagination=PaginationMeta.from_counts(page, page_size, total),
        disclaimer=HEALTHVAULT_DISCLAIMER,
    )


@router.post(
    "/healthvault/documents",
    response_model=ApiResponse[HealthVaultDocumentOut],
    status_code=status.HTTP_201_CREATED,
    summary="Upload a patient-provided medical document into private HealthVault storage",
)
async def upload_healthvault_document(
    title: str = Form(..., min_length=2, max_length=200),
    category: DocumentCategory = Form(...),
    record_date: date = Form(...),
    description: Optional[str] = Form(default=None, max_length=1000),
    appointment_id: Optional[int] = Form(default=None),
    file: UploadFile = File(...),
    current_user: User = Depends(require_roles("patient")),
    db: Session = Depends(get_db),
) -> ApiResponse[HealthVaultDocumentOut]:
    content = await file.read()
    doc = HealthVaultService(db).upload_patient_document(
        current_user=current_user,
        title=title,
        category=category,
        description=description,
        record_date=record_date,
        raw_filename=file.filename,
        declared_mime_type=file.content_type,
        file_bytes=content,
        appointment_id=appointment_id,
    )
    return ApiResponse(
        message="Document uploaded to HealthVault as PATIENT_UPLOADED (unverified).",
        data=doc,
    )


@router.get(
    "/healthvault/documents",
    response_model=PaginatedResponse[HealthVaultDocumentOut],
    summary="Search and filter patient HealthVault documents",
)
def list_healthvault_documents(
    q: Optional[str] = Query(default=None),
    category: Optional[DocumentCategory] = Query(default=None),
    source: Optional[DocumentSource] = Query(default=None),
    date_from: Optional[date] = Query(default=None),
    date_to: Optional[date] = Query(default=None),
    sort: str = Query(default="newest", pattern="^(newest|oldest)$"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(require_roles("patient")),
    db: Session = Depends(get_db),
) -> PaginatedResponse[HealthVaultDocumentOut]:
    items, total = HealthVaultService(db).list_documents(
        current_user=current_user,
        q=q,
        category=category,
        source=source,
        date_from=date_from,
        date_to=date_to,
        sort=sort,
        page=page,
        page_size=page_size,
    )
    return PaginatedResponse(
        data=items,
        pagination=PaginationMeta.from_counts(page, page_size, total),
        disclaimer=HEALTHVAULT_DISCLAIMER,
    )


@router.get(
    "/healthvault/documents/{document_id}",
    response_model=ApiResponse[HealthVaultDocumentOut],
    summary="Get HealthVault document metadata (authorized patient or consented doctor)",
)
def get_healthvault_document(
    document_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[HealthVaultDocumentOut]:
    doc = HealthVaultService(db).get_document_detail(document_id, current_user)
    return ApiResponse(data=doc)


@router.get(
    "/healthvault/documents/{document_id}/download",
    summary="Download HealthVault document file safely (authorized users only)",
)
def download_healthvault_document(
    document_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    content, mime_type, filename = HealthVaultService(db).download_document(
        document_id, current_user
    )
    safe_dl_name = sanitize_filename(filename).replace('"', "")
    return Response(
        content=content,
        media_type=mime_type,
        headers={"Content-Disposition": f'attachment; filename="{safe_dl_name}"'},
    )


@router.get(
    "/healthvault/documents/{document_id}/summary-pdf",
    summary="Download generated HealthVault document summary PDF",
)
def download_healthvault_document_summary_pdf(
    document_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    pdf_bytes, filename = HealthVaultService(db).download_document_summary_pdf(
        document_id, current_user
    )
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.patch(
    "/healthvault/documents/{document_id}",
    response_model=ApiResponse[HealthVaultDocumentOut],
    summary="Update metadata for a patient-uploaded HealthVault document",
)
def update_healthvault_document(
    document_id: int,
    payload: HealthVaultDocumentUpdate,
    current_user: User = Depends(require_roles("patient")),
    db: Session = Depends(get_db),
) -> ApiResponse[HealthVaultDocumentOut]:
    doc = HealthVaultService(db).update_document_metadata(document_id, payload, current_user)
    return ApiResponse(message="Document metadata updated.", data=doc)


@router.delete(
    "/healthvault/documents/{document_id}",
    response_model=ApiResponse[dict],
    summary="Archive and remove a patient-uploaded HealthVault document",
)
def delete_healthvault_document(
    document_id: int,
    current_user: User = Depends(require_roles("patient")),
    db: Session = Depends(get_db),
) -> ApiResponse[dict]:
    HealthVaultService(db).delete_document(document_id, current_user)
    return ApiResponse(
        message="Patient-uploaded document archived and removed from storage.",
        data={"archived_id": document_id},
    )


# ----------------------------------------------------------------------
# Prescriptions (Doctor-issued)
# ----------------------------------------------------------------------
@router.get(
    "/prescriptions/patients",
    response_model=ApiResponse[List[AuthorizedPatientOut]],
    summary="List patients authorized for the authenticated doctor",
)
def list_authorized_patients(
    current_user: User = Depends(require_roles("doctor")),
    db: Session = Depends(get_db),
) -> ApiResponse[List[AuthorizedPatientOut]]:
    patients = HealthVaultService(db).list_authorized_patients_for_doctor(current_user)
    return ApiResponse(data=patients)


@router.post(
    "/prescriptions",
    response_model=ApiResponse[PrescriptionOut],
    status_code=status.HTTP_201_CREATED,
    summary="Create a digital prescription (doctor only)",
)
def create_prescription(
    payload: PrescriptionCreateRequest,
    current_user: User = Depends(require_roles("doctor")),
    db: Session = Depends(get_db),
) -> ApiResponse[PrescriptionOut]:
    rx = HealthVaultService(db).create_prescription(payload, current_user)
    return ApiResponse(message="Prescription created.", data=rx)


@router.post(
    "/prescriptions/{prescription_id}/issue",
    response_model=ApiResponse[PrescriptionOut],
    summary="Issue a draft prescription (doctor only)",
)
def issue_prescription(
    prescription_id: int,
    current_user: User = Depends(require_roles("doctor")),
    db: Session = Depends(get_db),
) -> ApiResponse[PrescriptionOut]:
    rx = HealthVaultService(db).issue_prescription(prescription_id, current_user)
    return ApiResponse(message="Prescription issued.", data=rx)


@router.post(
    "/prescriptions/{prescription_id}/amend",
    response_model=ApiResponse[PrescriptionOut],
    summary="Amend an issued prescription while preserving amendment history (doctor only)",
)
def amend_prescription(
    prescription_id: int,
    payload: PrescriptionAmendRequest,
    current_user: User = Depends(require_roles("doctor")),
    db: Session = Depends(get_db),
) -> ApiResponse[PrescriptionOut]:
    rx = HealthVaultService(db).amend_prescription(prescription_id, payload, current_user)
    return ApiResponse(message="Prescription amended with history preserved.", data=rx)


@router.get(
    "/prescriptions/me",
    response_model=PaginatedResponse[PrescriptionOut],
    summary="List prescriptions for authenticated patient or issuing doctor",
)
def list_my_prescriptions(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(require_roles("patient", "doctor")),
    db: Session = Depends(get_db),
) -> PaginatedResponse[PrescriptionOut]:
    items, total = HealthVaultService(db).list_my_prescriptions(
        current_user, page=page, page_size=page_size
    )
    return PaginatedResponse(
        data=items,
        pagination=PaginationMeta.from_counts(page, page_size, total),
        disclaimer=HEALTHVAULT_DISCLAIMER,
    )


@router.get(
    "/prescriptions/{prescription_id}",
    response_model=ApiResponse[PrescriptionOut],
    summary="Get prescription details (owning patient or issuing doctor)",
)
def get_prescription_detail(
    prescription_id: int,
    current_user: User = Depends(require_roles("patient", "doctor")),
    db: Session = Depends(get_db),
) -> ApiResponse[PrescriptionOut]:
    rx = HealthVaultService(db).get_prescription_detail(prescription_id, current_user)
    return ApiResponse(data=rx)


@router.get(
    "/prescriptions/{prescription_id}/pdf",
    summary="Download prescription PDF (owning patient or issuing doctor)",
)
def download_prescription_pdf(
    prescription_id: int,
    current_user: User = Depends(require_roles("patient", "doctor")),
    db: Session = Depends(get_db),
) -> Response:
    pdf_bytes, filename = HealthVaultService(db).download_prescription_pdf(
        prescription_id, current_user
    )
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


# ----------------------------------------------------------------------
# Appointments (Distinct from bed reservations)
# ----------------------------------------------------------------------
@router.post(
    "/appointments",
    response_model=ApiResponse[AppointmentOut],
    status_code=status.HTTP_201_CREATED,
    summary="Request a doctor consultation appointment (patient only)",
)
def create_appointment(
    payload: AppointmentCreateRequest,
    current_user: User = Depends(require_roles("patient")),
    db: Session = Depends(get_db),
) -> ApiResponse[AppointmentOut]:
    apt = HealthVaultService(db).create_appointment(payload, current_user)
    return ApiResponse(message="Appointment requested.", data=apt)


@router.get(
    "/appointments/me",
    response_model=PaginatedResponse[AppointmentOut],
    summary="List appointments for authenticated patient or doctor",
)
def list_my_appointments(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(require_roles("patient", "doctor")),
    db: Session = Depends(get_db),
) -> PaginatedResponse[AppointmentOut]:
    items, total = HealthVaultService(db).list_my_appointments(
        current_user, page=page, page_size=page_size
    )
    return PaginatedResponse(
        data=items,
        pagination=PaginationMeta.from_counts(page, page_size, total),
    )


@router.get(
    "/appointments/{appointment_id}",
    response_model=ApiResponse[AppointmentOut],
    summary="Get appointment details",
)
def get_appointment_detail(
    appointment_id: int,
    current_user: User = Depends(require_roles("patient", "doctor")),
    db: Session = Depends(get_db),
) -> ApiResponse[AppointmentOut]:
    apt = HealthVaultService(db).get_appointment_detail(appointment_id, current_user)
    return ApiResponse(data=apt)


@router.post(
    "/appointments/{appointment_id}/cancel",
    response_model=ApiResponse[AppointmentOut],
    summary="Cancel an eligible appointment",
)
def cancel_appointment(
    appointment_id: int,
    payload: Optional[AppointmentCancelRequest] = None,
    current_user: User = Depends(require_roles("patient", "doctor")),
    db: Session = Depends(get_db),
) -> ApiResponse[AppointmentOut]:
    apt = HealthVaultService(db).cancel_appointment(appointment_id, payload, current_user)
    return ApiResponse(message="Appointment cancelled.", data=apt)


@router.post(
    "/appointments/{appointment_id}/confirm",
    response_model=ApiResponse[AppointmentOut],
    summary="Confirm a requested appointment (assigned doctor only)",
)
def confirm_appointment(
    appointment_id: int,
    current_user: User = Depends(require_roles("doctor")),
    db: Session = Depends(get_db),
) -> ApiResponse[AppointmentOut]:
    apt = HealthVaultService(db).confirm_appointment(appointment_id, current_user)
    return ApiResponse(message="Appointment confirmed.", data=apt)
