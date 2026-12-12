# VaidyaX Patient Navigation — User Guide

## 1. Selecting a Hospital
You can start navigation from:
- **Care Finder** (`/patient/care-finder`) -> **Navigate** button on any recommended hospital card.
- **Hospital Detail Modal** -> **Navigate to Hospital**.
- **Hospital Availability Portal** -> **Navigate to Hospital** after creating a prototype reservation.
- **My Bookings** (`/patient/bookings`) -> **Navigate** button on any booking card.

## 2. Granting Location Permission
VaidyaX never tracks your location automatically on page load.
- You can select a **Manual Odisha City Fallback** (e.g., Bhubaneswar, Cuttack, Puri) or click **Use My GPS Location** to share your browser location.
- Clicking **Start Navigation** activates continuous browser GPS tracking (`watchPosition`) while the page remains open.

## 3. Route Alternatives & ETA Estimates
- When OSRM returns multiple routes, VaidyaX compares them using a transparent heuristic (65% estimated travel time, 25% road distance, 10% route simplicity) and lets you pick any alternative manually.
- ETA is shown as a **range** (e.g., `13–19 min`) rather than an exact guarantee because public OSRM routing **does not include live traffic conditions**.

## 4. Arrival & Ending Navigation
- When your GPS position enters the arrival radius (`150 m`), VaidyaX prompts you to **Confirm Arrival** manually.
- Confirming arrival stops GPS tracking cleanly. It does **not** automatically check in your hospital booking; check-in is completed separately by hospital staff.
- You can click **End Navigation** at any time to stop GPS tracking immediately.

## 5. Browser Tracking Limitations
- Continuous GPS tracking only runs while the browser tab is active and location permission is granted.
- Closing the browser or revoking permission stops tracking.
