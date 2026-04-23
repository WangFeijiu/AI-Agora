from .base import IRepository
from .memory import InMemoryRepository

__all__ = ["IRepository", "InMemoryRepository"]

try:
    from .postgresql import PostgreSQLRepository
    __all__.append("PostgreSQLRepository")
except ImportError:
    pass


def create_repository(database_url: str | None = None) -> IRepository:
    if database_url:
        from .postgresql import PostgreSQLRepository
        return PostgreSQLRepository(database_url)
    return InMemoryRepository()
