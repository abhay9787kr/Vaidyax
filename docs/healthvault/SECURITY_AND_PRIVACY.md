# VaidyaX HealthVault — Security & Privacy

## 1. Storage Security
- Uploaded files are stored in `HEALTHVAULT_STORAGE_DIR` (`backend/runtime/healthvault_storage/`), outside `frontend/public/` and excluded from Git.
- Internal `storage_key`s are UUID-generated and **never** returned in API responses.
- `LocalFilesystemStorage._resolve_safe_path` blocks `..`, `/`, `\`, and leading-dot keys.

## 2. File Validation
- Enforces max upload size (`10 MB` default), allowed extensions (`.pdf`, `.jpg`, `.jpeg`, `.png`), MIME consistency, and magic-byte signatures.
- **Limitation**: No antivirus/malware scanner is integrated in this prototype.

## 3. Access Control & Consent
- Cross-patient access is blocked (`403 Forbidden`).
- `hospital_admin` and `platform_admin` cannot download private patient HealthVault documents or prescription PDFs.
- Doctors can access a patient's HealthVault documents or issue prescriptions only when an active `ConsentGrant` or `Appointment` relationship exists.
- No medical documents or prescription contents are ever sent to Gemini.

## 4. Audit Logging
- `healthvault_audit_logs` records `DOCUMENT_UPLOAD`, `DOCUMENT_VIEW`, `DOCUMENT_DOWNLOAD`, `DOCUMENT_UPDATE`, `DOCUMENT_ARCHIVE`, `PRESCRIPTION_CREATE`, `PRESCRIPTION_ISSUE`, `PRESCRIPTION_AMEND`, `PRESCRIPTION_VIEW`, `PRESCRIPTION_PDF_DOWNLOAD`, `APPOINTMENT_CREATE`, `APPOINTMENT_CANCEL`, and `ACCESS_DENIED` without logging file contents, passwords, or tokens.
