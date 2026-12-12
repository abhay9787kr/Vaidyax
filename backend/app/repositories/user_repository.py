from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.user import User


class UserRepository:
    """Data access methods for User entities."""

    def __init__(self, db: Session) -> None:
        self.db = db

    def get_by_id(self, user_id: int) -> Optional[User]:
        return self.db.get(User, user_id)

    def get_by_email(self, email: str) -> Optional[User]:
        stmt = select(User).where(User.email == email.lower())
        return self.db.scalar(stmt)

    def create(
        self,
        *,
        full_name: str,
        email: str,
        phone: str,
        role: str,
        password_hash: str,
        hospital_id: Optional[int] = None,
    ) -> User:
        user = User(
            full_name=full_name,
            email=email.lower(),
            phone=phone,
            role=role,
            password_hash=password_hash,
            hospital_id=hospital_id,
            is_active=True,
        )
        self.db.add(user)
        self.db.commit()
        self.db.refresh(user)
        return user
