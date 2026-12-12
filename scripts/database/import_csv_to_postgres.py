"""Import validated synthetic CSV datasets into the configured SQLAlchemy database (PostgreSQL or SQLite)."""

from __future__ import annotations

import argparse
import sys
from pathlib import Path
from typing import Dict, List, Tuple, Type

from sqlalchemy import delete, text
from sqlalchemy.orm import Session

PROJECT_ROOT = Path(__file__).resolve().parents[2]
BACKEND_DIR = PROJECT_ROOT / "backend"
VALIDATION_DIR = PROJECT_ROOT / "scripts" / "validation"
for path_entry in (BACKEND_DIR, VALIDATION_DIR):
    if str(path_entry) not in sys.path:
        sys.path.insert(0, str(path_entry))

from app.config import get_settings  # noqa: E402
from app.database.session import SessionLocal, engine  # noqa: E402
from app.models import (  # noqa: E402
    AccessLog,
    Base,
    BedInventory,
    ConsentGrant,
    Doctor,
    DoctorAvailability,
    Hospital,
    MedicalRecord,
    Patient,
    User,
)
from validate_csv import DEFAULT_DATA_DIR, validate_datasets  # noqa: E402

IMPORT_ORDER: List[Tuple[str, Type[Base]]] = [
    ("users", User),
    ("patients", Patient),
    ("hospitals", Hospital),
    ("bed_inventory", BedInventory),
    ("doctors", Doctor),
    ("doctor_availability", DoctorAvailability),
    ("medical_records", MedicalRecord),
    ("consent_grants", ConsentGrant),
    ("access_logs", AccessLog),
]


def _sync_postgres_sequences(session: Session) -> None:
    """Advance PostgreSQL serial sequences after explicit-ID inserts."""
    settings = get_settings()
    if settings.is_sqlite:
        return
    for _name, model in IMPORT_ORDER:
        table_name = model.__tablename__
        session.execute(
            text(
                f"SELECT setval(pg_get_serial_sequence('{table_name}', 'id'), "
                f"COALESCE((SELECT MAX(id) FROM {table_name}), 1), true)"
            )
        )


def import_datasets(
    data_dir: Path,
    reset: bool = True,
    session_factory=SessionLocal,
) -> Dict[str, int]:
    """Validate CSVs and import all entities in dependency order inside a transaction."""
    passed, parsed, errors = validate_datasets(data_dir)
    if not passed:
        raise RuntimeError(f"CSV validation failed with {len(errors)} error(s): {errors[0]}")

    counts: Dict[str, int] = {}
    with session_factory() as session:
        try:
            if reset:
                for _name, model in reversed(IMPORT_ORDER):
                    session.execute(delete(model))
                session.flush()

            for entity_name, model in IMPORT_ORDER:
                records = [model(**schema.model_dump()) for schema in parsed[entity_name]]
                session.add_all(records)
                session.flush()
                counts[entity_name] = len(records)

            # Assign demo hospital_admin users (id 1001..1040) to hospitals 1..40
            session.execute(
                text(
                    "UPDATE users SET hospital_id = id - 1000 "
                    "WHERE role = 'hospital_admin' AND hospital_id IS NULL "
                    "AND EXISTS (SELECT 1 FROM hospitals WHERE hospitals.id = users.id - 1000)"
                )
            )

            _sync_postgres_sequences(session)
            session.commit()
        except Exception:
            session.rollback()
            raise

    return counts


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Validate and import VaidyaX synthetic CSVs into the configured database."
    )
    parser.add_argument(
        "--data-dir",
        type=Path,
        default=DEFAULT_DATA_DIR,
        help="Directory containing generated CSV datasets.",
    )
    parser.add_argument(
        "--no-reset",
        action="store_true",
        help="Do not clear existing rows before importing (fails on duplicate primary keys).",
    )
    args = parser.parse_args()

    settings = get_settings()
    Base.metadata.create_all(bind=engine)

    counts = import_datasets(data_dir=args.data_dir, reset=not args.no_reset)
    total = sum(counts.values())
    print(f"IMPORT COMPLETE ({settings.database_backend_name}): {total} total rows imported.")
    for table_name, count in counts.items():
        print(f"  - {table_name:<22} {count:>5} rows")


if __name__ == "__main__":
    main()
