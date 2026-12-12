# VaidyaX — Security Audit Report

**Audit Date:** 2026-12-12

## Findings by Severity

### Critical
- None found.

### High
1. **Production SQLite / Weak JWT Secret Fallback (`backend/app/config.py`)** — **Fixed**
   - Added `Settings.validate_production_settings()` executed during FastAPI `lifespan` startup to reject SQLite and default/short `JWT_SECRET_KEY` when `APP_ENV=production`.
2. **WebSocket JWT in URL Query String (`backend/app/modules/realtime/`)** — **Mitigated (Phase 7)**
   - Verified `POST /api/v1/realtime/ticket` issues a 45-second single-use ticket bound to `user_id` and `role`, consumed during `WS /ws/v1/inventory?ticket=...`.

### Medium
1. **Frontend `sessionStorage` JWT Storage (`frontend/src/features/authentication/`)** — **Open (Prototype Trade-off)**
   - Threat model: `sessionStorage` limits persistence to the browser tab session (cleared on tab close/logout) but remains readable by XSS if an injection vulnerability occurred. Production hardening would migrate to `HttpOnly; Secure; SameSite=Lax` cookies with CSRF protection.
2. **No Antivirus / Malware Scanning on HealthVault Uploads (`backend/app/core/storage/validation.py`)** — **Open (Prototype Limitation)**
   - Uploads enforce 10 MB max size, allowed extensions (`.pdf`, `.jpg`, `.jpeg`, `.png`), MIME consistency, magic-byte signatures, UUID storage keys, and path-traversal protection, but no ClamAV/AV scanner is integrated.
3. **Public SOS AI Extraction Endpoint (`POST /api/v1/emergency/summary`)** — **Mitigated**
   - Protected by per-IP sliding-window rate limiting (`ASSISTANT_RATE_LIMIT_PER_MINUTE`) and `3..1200` char input bounds; never persists descriptions or logs prompts.

### Low / Informational
- **CORS Allowlist**: Restricted via `ALLOWED_ORIGINS` (disallowing `*` in production).
- **Secrets & Logs**: `GEMINI_API_KEY` and `JWT_SECRET_KEY` are backend-only; `RequestLoggingMiddleware` logs method, path, status, and duration only.
- **Authorization Verified**: Cross-patient HealthVault downloads (`403`), `hospital_admin`/`platform_admin` HealthVault downloads (`403`), cross-hospital inventory updates (`403`), and patient prescription creation (`403`) are all enforced server-side.

> **Disclaimer**: This audit does not constitute formal regulatory compliance (HIPAA/DPDP/DISHA) or third-party penetration-test certification.
