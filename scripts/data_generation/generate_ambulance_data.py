"""Generate deterministic synthetic Ambulance Grid CSV datasets for VaidyaX (Odisha demo).

All generated records are synthetic demonstration data grounded in Bhubaneswar and
other Odisha cities, with strict isolation between simulation fleet records and
live-operations demonstration vehicles.
"""

from __future__ import annotations

import csv
import random
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_OUTPUT_DIR = PROJECT_ROOT / "data" / "generated"
ANCHOR_UTC = datetime(2026, 12, 12, 9, 0, 0, tzinfo=timezone.utc)

# Grounded Bhubaneswar road corridors / intersections for realistic fleet placement
BHUBANESWAR_NODES = [
    ("Patia Square", 20.3533, 85.8266),
    ("KIIT Square", 20.3548, 85.8189),
    ("Jayadev Vihar", 20.2995, 85.8245),
    ("Saheed Nagar", 20.2906, 85.8452),
    ("Master Canteen", 20.2689, 85.8433),
    ("Khandagiri Square", 20.2569, 85.7792),
    ("AIIMS Sijua", 20.2367, 85.7644),
    ("Rasulgarh Square", 20.2932, 85.8648),
    ("Kalpana Square", 20.2557, 85.8414),
    ("Unit-6 Hospital Road", 20.2654, 85.8249),
    ("Chandrasekharpur", 20.3264, 85.8183),
    ("Vani Vihar", 20.2951, 85.8416),
    ("Acharya Vihar", 20.2968, 85.8336),
    ("Baramunda", 20.2788, 85.7999),
    ("Kalinga Nagar", 20.2442, 85.7568),
    ("CRP Square", 20.2874, 85.8124),
    ("Nayapalli", 20.2896, 85.8065),
    ("Bomikhal", 20.2856, 85.8531),
    ("Old Town Lingaraj", 20.2382, 85.8338),
    ("Pokhariput", 20.2445, 85.8027),
    ("Cuttack Badambadi", 20.4625, 85.8830),
    ("Cuttack Mangalabag", 20.4712, 85.8886),
    ("Puri Grand Road", 19.8135, 85.8312),
    ("Infocity Avenue", 20.3452, 85.8091),
]

CAPABILITY_CATALOG: Dict[str, str] = {
    "BASIC_LIFE_SUPPORT": "Basic Life Support (BLS)",
    "ADVANCED_LIFE_SUPPORT": "Advanced Life Support (ALS)",
    "CRITICAL_CARE": "Critical Care Transport",
    "OXYGEN_SUPPORT": "Medical Oxygen Supply",
    "DEFIBRILLATOR": "Automated External / Manual Defibrillator",
    "CARDIAC_MONITOR": "Multi-Parameter Cardiac Monitor",
    "VENTILATOR": "Portable ICU Ventilator",
    "STRETCHER": "Hydraulic Ambulance Stretcher",
    "TRAINED_EMT": "Trained Emergency Medical Technician",
    "NEONATAL_INCUBATOR": "Neonatal Transport Incubator",
}

TYPE_CAPABILITY_PROFILES: Dict[str, List[str]] = {
    "BLS": ["BASIC_LIFE_SUPPORT", "OXYGEN_SUPPORT", "STRETCHER", "TRAINED_EMT"],
    "ALS": [
        "BASIC_LIFE_SUPPORT",
        "ADVANCED_LIFE_SUPPORT",
        "OXYGEN_SUPPORT",
        "DEFIBRILLATOR",
        "CARDIAC_MONITOR",
        "STRETCHER",
        "TRAINED_EMT",
    ],
    "ICU_CRITICAL": [
        "BASIC_LIFE_SUPPORT",
        "ADVANCED_LIFE_SUPPORT",
        "CRITICAL_CARE",
        "OXYGEN_SUPPORT",
        "DEFIBRILLATOR",
        "CARDIAC_MONITOR",
        "VENTILATOR",
        "STRETCHER",
        "TRAINED_EMT",
    ],
    "NEONATAL": [
        "BASIC_LIFE_SUPPORT",
        "ADVANCED_LIFE_SUPPORT",
        "OXYGEN_SUPPORT",
        "VENTILATOR",
        "NEONATAL_INCUBATOR",
        "TRAINED_EMT",
    ],
    "PATIENT_TRANSPORT": ["BASIC_LIFE_SUPPORT", "STRETCHER"],
}


def _write_csv(path: Path, fieldnames: List[str], rows: List[Dict[str, Any]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", newline="", encoding="utf-8") as fh:
        writer = csv.DictWriter(fh, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)


def generate_all(output_dir: Path = DEFAULT_OUTPUT_DIR, seed: int = 2026) -> Dict[str, int]:
    rng = random.Random(seed)
    ambulances: List[Dict[str, Any]] = []
    capabilities: List[Dict[str, Any]] = []
    drivers: List[Dict[str, Any]] = []
    incidents: List[Dict[str, Any]] = []
    missions: List[Dict[str, Any]] = []
    location_history: List[Dict[str, Any]] = []

    types_cycle = ["ALS", "BLS", "ICU_CRITICAL", "BLS", "ALS", "NEONATAL", "BLS", "PATIENT_TRANSPORT"]

    # 1. Generate 24 Simulation Fleet Ambulances (Bhubaneswar & nearby corridor)
    for idx in range(1, 25):
        node_name, lat, lon = BHUBANESWAR_NODES[(idx - 1) % len(BHUBANESWAR_NODES)]
        amb_type = types_cycle[(idx - 1) % len(types_cycle)]
        status = "OFFLINE" if idx == 23 else ("MAINTENANCE" if idx == 24 else "AVAILABLE")
        # Slight deterministic offset so vehicles sit cleanly along corridors
        j_lat = round(lat + rng.uniform(-0.0025, 0.0025), 6)
        j_lon = round(lon + rng.uniform(-0.0025, 0.0025), 6)
        last_upd = (
            ANCHOR_UTC - timedelta(minutes=25 if status == "OFFLINE" else rng.randint(0, 2))
        ).isoformat()

        ambulances.append(
            {
                "id": idx,
                "vehicle_code": f"SIM-AMB-{idx:03d}",
                "registration_number": f"OD-02-SIM-{1000 + idx}",
                "ambulance_type": amb_type,
                "operator_name": f"CareGrid Demo Fleet — {node_name}",
                "hospital_id": ((idx - 1) % 10) + 1,
                "operational_status": status,
                "current_latitude": j_lat,
                "current_longitude": j_lon,
                "last_location_update": last_upd,
                "is_active": True,
                "is_simulation": True,
                "data_source": "synthetic_demo",
            }
        )
        for cap_code in TYPE_CAPABILITY_PROFILES[amb_type]:
            capabilities.append(
                {
                    "ambulance_id": idx,
                    "capability_code": cap_code,
                    "label": CAPABILITY_CATALOG[cap_code],
                    "verified_in_fleet": True,
                }
            )
        location_history.append(
            {
                "ambulance_id": idx,
                "mission_id": "",
                "latitude": j_lat,
                "longitude": j_lon,
                "accuracy_meters": 12.0,
                "speed_kmh": 0.0,
                "heading_deg": 0.0,
                "location_source": "simulation_seed",
                "recorded_at": last_upd,
            }
        )

    # 2. Generate 8 Live-Operations Demo Fleet Ambulances (strictly is_simulation=False)
    for offset in range(1, 9):
        amb_id = 24 + offset
        node_name, lat, lon = BHUBANESWAR_NODES[(offset - 1) * 2]
        amb_type = ["ALS", "BLS", "ICU_CRITICAL", "BLS", "ALS", "BLS", "NEONATAL", "ALS"][
            offset - 1
        ]
        status = "OFFLINE" if offset == 8 else "AVAILABLE"
        j_lat = round(lat + rng.uniform(-0.0018, 0.0018), 6)
        j_lon = round(lon + rng.uniform(-0.0018, 0.0018), 6)
        last_upd = (
            ANCHOR_UTC - timedelta(minutes=20 if status == "OFFLINE" else 1)
        ).isoformat()

        ambulances.append(
            {
                "id": amb_id,
                "vehicle_code": f"AMB-OD-{offset:03d}",
                "registration_number": f"OD-02-VA-{2000 + offset}",
                "ambulance_type": amb_type,
                "operator_name": f"VaidyaX Demo Unit — {node_name}",
                "hospital_id": offset,
                "operational_status": status,
                "current_latitude": j_lat,
                "current_longitude": j_lon,
                "last_location_update": last_upd,
                "is_active": True,
                "is_simulation": False,
                "data_source": "synthetic_demo",
            }
        )
        for cap_code in TYPE_CAPABILITY_PROFILES[amb_type]:
            capabilities.append(
                {
                    "ambulance_id": amb_id,
                    "capability_code": cap_code,
                    "label": CAPABILITY_CATALOG[cap_code],
                    "verified_in_fleet": True,
                }
            )
        drivers.append(
            {
                "id": offset,
                "driver_email": f"driver.{offset}@demo.vaidyax.in",
                "full_name": f"Demo Driver {offset} ({node_name})",
                "phone": f"+91986100{100 + offset}",
                "ambulance_id": amb_id,
                "verification_status": "VERIFIED_DEMO",
                "duty_status": "OFF_DUTY" if offset == 8 else "ON_DUTY",
                "last_seen_at": last_upd,
            }
        )
        location_history.append(
            {
                "ambulance_id": amb_id,
                "mission_id": "",
                "latitude": j_lat,
                "longitude": j_lon,
                "accuracy_meters": 10.0,
                "speed_kmh": 0.0,
                "heading_deg": 0.0,
                "location_source": "synthetic_demo_gps",
                "recorded_at": last_upd,
            }
        )

    # 3. Generate sample historical completed simulation incidents & missions for baseline metrics
    sample_scenarios = [
        ("CARDIAC_EMERGENCY", "CRITICAL", "Jayadev Vihar cardiac distress report", 20.2995, 85.8245, 1, 1),
        ("TRAUMA_INJURY", "HIGH", "Rasulgarh road trauma transport", 20.2932, 85.8648, 2, 2),
        ("GENERAL_EMERGENCY", "MEDIUM", "Patia general emergency transport", 20.3533, 85.8266, 3, 3),
    ]
    for m_idx, (cat, prio, desc, ilat, ilon, amb_id, hosp_id) in enumerate(sample_scenarios, start=1):
        req_at = ANCHOR_UTC - timedelta(hours=2, minutes=m_idx * 15)
        comp_at = req_at + timedelta(minutes=14 + m_idx * 2)
        incidents.append(
            {
                "id": m_idx,
                "incident_code": f"INC-DEMO-{m_idx:04d}",
                "emergency_category": cat,
                "description": desc,
                "priority": prio,
                "latitude": ilat,
                "longitude": ilon,
                "location_accuracy": 15.0,
                "location_consent": True,
                "incident_status": "COMPLETED",
                "is_simulation": True,
                "data_source": "synthetic_demo",
                "requested_at": req_at.isoformat(),
            }
        )
        missions.append(
            {
                "id": m_idx,
                "mission_code": f"MSN-DEMO-{m_idx:04d}",
                "incident_id": m_idx,
                "ambulance_id": amb_id,
                "pickup_latitude": ilat,
                "pickup_longitude": ilon,
                "destination_hospital_id": hosp_id,
                "mission_status": "COMPLETED",
                "assigned_at": (req_at + timedelta(seconds=18)).isoformat(),
                "completed_at": comp_at.isoformat(),
                "estimated_distance_km": round(3.2 + m_idx * 0.9, 2),
                "estimated_duration_min": round(9.0 + m_idx * 2.0, 1),
                "assignment_reason": (
                    f"SIM-AMB-{amb_id:03d} selected: verified capability match, available status, "
                    "fresh GPS, and lowest eligible response time."
                ),
                "dispatch_score": round(0.92 - m_idx * 0.03, 3),
                "is_simulation": True,
            }
        )

    _write_csv(
        output_dir / "ambulances.csv",
        list(ambulances[0].keys()),
        ambulances,
    )
    _write_csv(
        output_dir / "ambulance_capabilities.csv",
        list(capabilities[0].keys()),
        capabilities,
    )
    _write_csv(
        output_dir / "ambulance_drivers.csv",
        list(drivers[0].keys()),
        drivers,
    )
    _write_csv(
        output_dir / "ambulance_incidents.csv",
        list(incidents[0].keys()),
        incidents,
    )
    _write_csv(
        output_dir / "ambulance_missions.csv",
        list(missions[0].keys()),
        missions,
    )
    _write_csv(
        output_dir / "ambulance_location_history.csv",
        list(location_history[0].keys()),
        location_history,
    )

    return {
        "ambulances": len(ambulances),
        "ambulance_capabilities": len(capabilities),
        "ambulance_drivers": len(drivers),
        "ambulance_incidents": len(incidents),
        "ambulance_missions": len(missions),
        "ambulance_location_history": len(location_history),
    }


if __name__ == "__main__":
    counts = generate_all()
    print("Generated Ambulance Grid CSV datasets:", counts)
