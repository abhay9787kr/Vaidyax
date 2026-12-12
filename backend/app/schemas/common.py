from math import ceil
from typing import Generic, List, Optional, TypeVar

from pydantic import BaseModel, Field

T = TypeVar("T")


class PaginationMeta(BaseModel):
    """Standard pagination metadata."""

    page: int = Field(ge=1)
    page_size: int = Field(ge=1)
    total_items: int = Field(ge=0)
    total_pages: int = Field(ge=0)

    @classmethod
    def from_counts(cls, page: int, page_size: int, total_items: int) -> "PaginationMeta":
        total_pages = ceil(total_items / page_size) if total_items > 0 else 0
        return cls(
            page=page,
            page_size=page_size,
            total_items=total_items,
            total_pages=total_pages,
        )


class ApiResponse(BaseModel, Generic[T]):
    """Standard non-paginated API response envelope."""

    success: bool = True
    message: str = "OK"
    data: T


class PaginatedResponse(BaseModel, Generic[T]):
    """Standard paginated API response envelope."""

    success: bool = True
    message: str = "OK"
    data: List[T]
    pagination: PaginationMeta
    disclaimer: Optional[str] = None
