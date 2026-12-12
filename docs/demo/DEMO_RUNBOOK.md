# VaidyaX — Hackathon Demo Runbook (5–7 Minutes)

> **Mandatory Disclosure:** All hospital locations, bed counts, doctors, patients, and medical records in this demonstration are **synthetic Odisha demonstration data** (5,850 rows). VaidyaX is **not** connected to live hospital inventory systems and does **not** dispatch ambulances or reserve beds.

## 1. Startup Commands

**Terminal 1 — Backend (FastAPI + WebSockets):**
```bash
cd backend
.venv/bin/uvicorn app.main:app --reload --port 8000
```

**Terminal 2 — Frontend (React + Vite):**
```bash
cd frontend
npm run dev
```

Open `http://localhost:5173` (and optionally a second incognito window for the two-session real-time sync demo).

## 2. Demo Credentials (Synthetic Accounts)

| Role | Email | Password | Notes |
|---|---|---|---|
| **Patient** | `patient.1@demo.vaidyax.in` | `demo-pass-1` | Has pre-seeded records & consents |
| **Doctor** | `doctor.501@demo.vaidyax.in` | `demo-pass-501` | Affiliated with Hospital #1 |
| **Hospital Admin** | `hospital.admin.1001@demo.vaidyax.in` | `demo-pass-1001` | Manages Hospital #1 inventory |
| **Platform Admin** | `platform.admin.1041@demo.vaidyax.in` | `demo-pass-1041` | Platform-wide synthetic metrics |

## 3. Recommended 5–7 Minute Demo Sequence

1. **Minute 0:00–0:45 — Landing Page & Transparency**:
   - Show `/` ("Healthcare, connected when it matters most.") and highlight the synthetic data transparency notice.
2. **Minute 0:45–2:00 — Patient Emergency Discovery, Map & OSRM Routing**:
   - Sign in as **Patient** (`patient.1@demo.vaidyax.in` via the quick-fill demo card).
   - Open **Emergency Care** (`/patient/emergency`), note the `Sync: Connected` indicator (authenticated via single-use WebSocket ticket).
   - Click **Use My Location** (or select **Bhubaneswar** fallback), filter by **ICU**, click a hospital marker/card, and click **Road Route** to display the OSRM driving polyline and estimated road distance/duration.
3. **Minute 2:00–3:30 — Two-Session Real-Time Inventory Sync**:
   - In a second browser window, sign in as **Hospital Admin** (`hospital.admin.1001@demo.vaidyax.in`) and open **Bed Inventory** (`/hospital/inventory`).
   - Update **General** or **ICU** `occupied_beds` and click **Save Inventory** (available beds are computed server-side).
   - Switch back to the **Patient** window and show that the hospital card and map update automatically without refreshing.
4. **Minute 3:30–5:00 — Multilingual AI Navigation Assistant (English, Hindi, Odia)**:
   - Open **AI Assistant** (`/patient/assistant`).
   - Ask in English: `"Find hospitals near Bhubaneswar with available ICU beds."`
   - Switch language to **ଓଡ଼ିଆ** and send: `"ଭୁବନେଶ୍ୱର ନିକଟରେ ହସ୍ପିଟାଲ୍ ଖୋଜନ୍ତୁ।"`
   - Switch to **हिंदी** and send: `"उपलब्ध ICU बेड वाले अस्पताल दिखाएं।"`
   - Demonstrate safety boundary: `"I have severe chest pain and cannot breathe"` -> immediate **112** emergency guidance.
5. **Minute 5:00–6:15 — Medical Records & Consent Revocation**:
   - Open **Medical Records** (`/patient/records`) and **Consents** (`/patient/consents`).
   - Grant consent for a record to User `501` (`doctor.501@demo.vaidyax.in`), then click **Revoke Consent** to show immediate revocation.
6. **Minute 6:15–6:45 — Doctor & Platform Admin Overview**:
   - Briefly show `/doctor/dashboard` (read-only schedule) and `/admin/dashboard` (200 hospitals, 500 doctors, 500 patients).

## 4. Fallback Plans

- **If Gemini quota (`429`) or API is unavailable**: Use the manual **Emergency Care**, **Hospitals**, and **Doctors** pages — all REST discovery and filtering remain 100% functional without Gemini.
- **If WebSocket (`ws://`) is blocked**: The UI automatically displays `Sync: Disconnected (REST fallback active)` with a **Refresh** button; all hospital and inventory APIs continue working normally.
- **If OSRM or OpenStreetMap tiles are slow/unreachable**: Straight-line Haversine distances and hospital cards remain visible with a non-blocking notice.

## 5. Database Reset Command (Before Demo)

```bash
backend/.venv/bin/python scripts/database/import_csv_to_postgres.py
```
