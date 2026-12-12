# VaidyaX Ambulance Grid — Jury Demo Guide

## 1. Start Backend & Frontend
```bash
# Terminal 1 (Backend)
cd /Users/abhaykumar/Desktop/Vaidyax/backend
.venv/bin/uvicorn app.main:app --reload --port 8000

# Terminal 2 (Frontend)
cd /Users/abhaykumar/Desktop/Vaidyax/frontend
npm run dev
```

## 2. Demo Accounts
- **Platform Admin (Command Centre + Simulation)**: `platform.admin.1041@demo.vaidyax.in` / `demo-pass-1041`
- **Patient (Request & Track Ambulance)**: `patient.1@demo.vaidyax.in` / `demo-pass-1`
- **Ambulance Driver (Mobile Console & GPS)**: `driver.1@demo.vaidyax.in` / `demo-pass-driver-1`

## 3. Demonstration Flow
1. **Command Centre (`/ambulance-grid`)**: Sign in as Platform Admin, open **Ambulance Grid** in the sidebar, verify `SIMULATION MODE — SYNTHETIC DATA`, click **Start Simulation**, adjust speed (`2x` / `5x`), click **Generate Emergency**, and click any moving vehicle or incident to inspect CareGrid dispatch scores and hospital recommendations.
2. **Patient Booking (`/patient/ambulance` & `/patient/emergency`)**: Sign in as Patient, open **Request Ambulance** (or click **Request Ambulance** from Emergency SOS), confirm pickup consent, submit a `CARDIAC_EMERGENCY`, and watch the live lifecycle & approaching ambulance map.
3. **Driver Console (`/driver/ambulance`)**: Sign in as Driver, toggle **Go On Duty**, enable **Share Live GPS**, accept/progress an assigned mission, and observe synchronized updates on the Command Centre.
