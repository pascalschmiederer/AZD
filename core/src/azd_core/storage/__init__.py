"""Persistent history storage (SQLite from the standard library); see docs/DATENMODELL.md."""

from .schema import DB_SCHEMA_VERSION, StorageError, StorageTooNewError
from .sqlite import SqliteStorage, StorageState, stored_schema_version

__all__ = [
    "DB_SCHEMA_VERSION",
    "SqliteStorage",
    "StorageError",
    "StorageState",
    "StorageTooNewError",
    "stored_schema_version",
]
