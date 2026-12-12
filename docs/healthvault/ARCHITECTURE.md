# VaidyaX HealthVault — Architecture

> **Synthetic Demonstration Notice**: All medical documents, prescriptions, and appointments in this prototype use synthetic demonstration data. Generated PDFs are demonstration records and are not legally certified medical documents.

## 1. Overview
HealthVault (`backend/app/modules/healthvault/` and `frontend/src/features/healthvault/`) extends VaidyaX's patient and doctor portals with:
- Private personal medical document storage (`healthvault_documents`)
- Doctor-issued digital prescriptions with medication entries & amendment history (`prescriptions`, `prescription_medications`, `prescription_amendments`)
- Doctor consultation appointments (`appointments`, distinct from hospital bed reservations)
- Chronological medical timeline & real-time DB summary
- ReportLab-powered structured PDF generation

## 2. Storage Abstraction (`backend/app/core/storage/`)
- `StorageBackend` (`interface.py`): Abstract interface (`save`, `read`, `delete`, `exists`) designed so local filesystem storage can be swapped for cloud object storage.
- `LocalFilesystemStorage` (`local.py`): Stores files in `HEALTHVAULT_STORAGE_DIR` (default `backend/runtime/healthvault_storage/`, excluded from Git and outside `frontend/public/`). Uses UUID-generated `storage_key`s and strict path-traversal containment checks.
- `validation.py`: Validates upload size (`HEALTHVAULT_MAX_UPLOAD_BYTES`, default 10 MB), allowed extensions (`.pdf`, `.jpg`, `.jpeg`, `.png`), MIME consistency, and magic-byte file signatures (`%PDF-`, `\xff\xd8\xff`, `\x89PNG\r\n\x1a\n`).

## 3. Document Source Distinction
Every document explicitly tracks `source` (`PATIENT_UPLOADED`, `DOCTOR_ISSUED`, `HOSPITAL_ISSUED`, `SYSTEM_GENERATED`) and `verification_status` (`UNVERIFIED_PATIENT_UPLOAD`, `VERIFIED_HEALTHCARE_RECORD`). Patient uploads are unconditionally forced to `PATIENT_UPLOADED` / `UNVERIFIED_PATIENT_UPLOAD` on the backend.

## 4. Prescription Lifecycle & Amendments
- Only authenticated `doctor` users with an active `ConsentGrant` or `Appointment` with the patient can create, issue (`DRAFT -> ISSUED`), or amend (`ISSUED -> AMENDED`) prescriptions.
- Amending an issued prescription records an immutable `PrescriptionAmendment` snapshot of the prior instructions and medications.

## 5. PDF Generation (`pdf_service.py`)
- Uses `reportlab` from trusted database records only (with XML escaping via `xml.sax.saxutils.escape`).
- Never fabricates handwritten signatures or medical registration numbers.

## 6. Data Retention & Deletion
- Patients may delete only `PATIENT_UPLOADED` documents (`is_archived = True`, `archived_at` recorded, underlying file removed from private storage, audit log preserved).
- `DOCTOR_ISSUED` and `HOSPITAL_ISSUED` records cannot be deleted or modified by patients (`403 Forbidden`).
