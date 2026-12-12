import secrets
import threading
import time
from dataclasses import dataclass
from typing import Dict, Optional


@dataclass(frozen=True)
class AppointmentChallengeRecord:
    patient_id: int
    doctor_id: int
    doctor_availability_id: int
    expires_at_monotonic: float


class AppointmentConfirmationChallengeStore:
    """In-memory single-use confirmation challenge store for SOS appointment booking.

    Single-process demonstration store; multi-worker production deployments require
    a shared store such as Redis.
    """

    def __init__(self, ttl_seconds: int = 120) -> None:
        self._ttl_seconds = ttl_seconds
        self._lock = threading.Lock()
        self._challenges: Dict[str, AppointmentChallengeRecord] = {}

    def issue(
        self, *, patient_id: int, doctor_id: int, doctor_availability_id: int
    ) -> tuple[str, int]:
        token = secrets.token_urlsafe(32)
        now = time.monotonic()
        with self._lock:
            self._prune_expired_locked(now)
            self._challenges[token] = AppointmentChallengeRecord(
                patient_id=patient_id,
                doctor_id=doctor_id,
                doctor_availability_id=doctor_availability_id,
                expires_at_monotonic=now + self._ttl_seconds,
            )
        return token, self._ttl_seconds

    def consume(
        self,
        token: Optional[str],
        *,
        patient_id: int,
        doctor_id: int,
        doctor_availability_id: int,
    ) -> bool:
        if not token:
            return False
        now = time.monotonic()
        with self._lock:
            self._prune_expired_locked(now)
            rec = self._challenges.get(token)
            if rec is None:
                return False
            if rec.expires_at_monotonic <= now:
                self._challenges.pop(token, None)
                return False
            if (
                rec.patient_id != patient_id
                or rec.doctor_id != doctor_id
                or rec.doctor_availability_id != doctor_availability_id
            ):
                return False
            # Consume exactly once only after binding matches
            self._challenges.pop(token, None)
            return True

    def _prune_expired_locked(self, now: float) -> None:
        expired = [k for k, v in self._challenges.items() if v.expires_at_monotonic <= now]
        for k in expired:
            self._challenges.pop(k, None)


appointment_challenge_store = AppointmentConfirmationChallengeStore(ttl_seconds=120)
