import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from importlib.metadata import version

from fastapi import Depends, FastAPI
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from scalar_fastapi import get_scalar_api_reference

from aptum_api.core.config import get_settings
from aptum_api.core.dependencies import get_current_user
from aptum_api.core.exceptions import UnavailableError, register_exception_handlers
from aptum_api.core.logging_config import configure_logging
from aptum_api.modules.ai_settings.router import router as ai_settings_router
from aptum_api.modules.audit.router import router as audit_router
from aptum_api.modules.auth.router import router as auth_router
from aptum_api.modules.backup.router import router as backup_router
from aptum_api.modules.commons.router import router as commons_router
from aptum_api.modules.companies.router import router as companies_router
from aptum_api.modules.cv_export.router import router as cv_export_router
from aptum_api.modules.cv_import.router import router as cv_import_router
from aptum_api.modules.cv_review.router import router as cv_review_router
from aptum_api.modules.cvs.collection_router import router as cv_collection_router
from aptum_api.modules.cvs.router import router as cv_router
from aptum_api.modules.roles.router import router as roles_router
from aptum_api.modules.setup.code import announce_setup_code
from aptum_api.modules.setup.router import router as setup_router
from aptum_api.modules.setup.state import SetupGate, installation_status
from aptum_api.modules.skill_categories.router import router as skill_categories_router
from aptum_api.modules.skills.router import router as skills_router
from aptum_api.modules.system.router import router as system_router
from aptum_api.modules.text_improvement.router import router as text_improvement_router
from aptum_api.modules.users.admin_router import router as admin_users_router
from aptum_api.modules.users.router import router as users_router

logger = logging.getLogger(__name__)


def _announce_setup() -> None:
    try:
        if not installation_status.is_installed():
            announce_setup_code()
    except UnavailableError as exc:
        logger.error("%s: requests answer 503 until it responds", exc.detail)


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    configure_logging(get_settings().log_level)
    await run_in_threadpool(_announce_setup)
    yield


docs_enabled = not get_settings().is_production

app = FastAPI(
    title="Aptum API",
    version=version("aptum-api"),
    lifespan=lifespan,
    docs_url=None,
    redoc_url=None,
    openapi_url="/openapi.json" if docs_enabled else None,
)

register_exception_handlers(app)

app.add_middleware(SetupGate)

cors_origins = get_settings().cors_origin_list
if cors_origins:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=cors_origins,
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=["Content-Disposition"],
    )

app.include_router(setup_router)
app.include_router(auth_router)
app.include_router(users_router)
app.include_router(ai_settings_router)
app.include_router(cv_router)
app.include_router(skill_categories_router)
app.include_router(cv_export_router)
app.include_router(cv_import_router)
app.include_router(text_improvement_router)
app.include_router(cv_review_router)
app.include_router(cv_collection_router)
app.include_router(backup_router)
app.include_router(commons_router)
app.include_router(companies_router)
app.include_router(skills_router)
app.include_router(admin_users_router)
app.include_router(roles_router)
app.include_router(audit_router)
app.include_router(system_router)


class HealthRead(BaseModel):
    status: str


@app.get("/health")
def health() -> HealthRead:
    return HealthRead(status="ok")


class VersionRead(BaseModel):
    version: str


@app.get("/version", dependencies=[Depends(get_current_user)])
def api_version() -> VersionRead:
    return VersionRead(version=app.version)


if docs_enabled:

    @app.get("/docs", include_in_schema=False)
    def scalar_docs():
        return get_scalar_api_reference(openapi_url=app.openapi_url, title=app.title)
