from enum import StrEnum
from typing import Annotated

from pydantic import BaseModel, Field, StringConstraints, model_validator

from aptum_api.common.types import Email, Password
from aptum_api.modules.setup.state import SetupState

PersonName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]


class AppConfigRead(BaseModel):
    installation_name: str
    multi_accounts: bool


class SetupStatusRead(BaseModel):
    state: SetupState
    database_from_env: bool
    bundled_database_available: bool
    version: str | None = Field(description="Null once installed")


class DatabaseMode(StrEnum):
    bundled = "bundled"
    external = "external"


class DatabaseChoice(BaseModel):
    mode: DatabaseMode
    url: str | None = Field(default=None, max_length=2048, description="Needed when `mode` is `external`")

    @model_validator(mode="after")
    def _external_needs_url(self) -> "DatabaseChoice":
        if self.mode is DatabaseMode.external and not (self.url and self.url.strip()):
            raise ValueError("url is required for an external database")
        return self


class DatabaseTestRead(BaseModel):
    ok: bool
    postgres_version: str | None
    vector_available: bool
    has_aptum_data: bool
    error: str | None
    warnings: list[str]


class AdminCreate(BaseModel):
    first_name: PersonName
    last_name: PersonName
    email: Email
    password: Password


class InstallRequest(BaseModel):
    installation_name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
    admin: AdminCreate
    install_demo: bool
    multi_accounts: bool
