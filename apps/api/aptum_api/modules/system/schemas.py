from datetime import datetime

from pydantic import BaseModel, Field


class ServerRead(BaseModel):
    hostname: str
    operating_system: str
    kernel: str
    architecture: str
    python_version: str
    cpu_count: int | None
    memory_bytes: int | None
    environment: str
    started_at: datetime


class StorageRead(BaseModel):
    path: str
    total_bytes: int
    used_bytes: int
    free_bytes: int = Field(description="What Aptum can still use, without the space reserved for the system")


class DatabaseRead(BaseModel):
    host: str
    port: int
    name: str
    postgres_version: str
    vector_version: str | None
    migration: str | None
    size_bytes: int


class SystemInfoRead(BaseModel):
    installation_name: str | None
    installed_at: datetime | None
    api_version: str
    server: ServerRead
    storage: StorageRead | None = Field(description="Null when the data directory cannot be read")
    database: DatabaseRead
