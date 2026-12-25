import logging
from importlib.metadata import version
from threading import Lock

from alembic.util import CommandError
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from aptum_api.common.constants import DEFAULT_INSTALLATION_NAME
from aptum_api.common.enums import AuditAction, AuditEntity, UserRole
from aptum_api.core.exceptions import AptumError, ConflictError
from aptum_api.db.connection import (
    bundled_database_url,
    current_database_url,
    database_from_env,
    save_connection,
)
from aptum_api.db.prepare import prepare_database
from aptum_api.db.session import SessionLocal, reset_engine
from aptum_api.db.url import InvalidDatabaseUrlError, normalize_database_url
from aptum_api.modules.audit.service import AuditService
from aptum_api.modules.auth.passwords import hash_password
from aptum_api.modules.profile.models import Profile
from aptum_api.modules.roles.repository import RoleRepository
from aptum_api.modules.setup.code import forget_setup_code
from aptum_api.modules.setup.database_check import check_database, failed_test
from aptum_api.modules.setup.repository import SetupRepository
from aptum_api.modules.setup.sample_cv import SAMPLE_CV, SAMPLE_PROFILE_NAME
from aptum_api.modules.setup.schemas import (
    AppConfigRead,
    DatabaseChoice,
    DatabaseMode,
    DatabaseTestRead,
    InstallRequest,
    SetupStatusRead,
)
from aptum_api.modules.setup.state import SetupState, installation_status
from aptum_api.modules.setup.write_cv import write_cv
from aptum_api.modules.users.models import User
from aptum_api.modules.users.service import UserService

logger = logging.getLogger(__name__)

ALREADY_INSTALLED = "Already installed"

_setup_lock = Lock()


def read_status() -> SetupStatusRead:
    state = installation_status.read_live()
    return SetupStatusRead(
        state=state,
        database_from_env=database_from_env(),
        bundled_database_available=bundled_database_url() is not None,
        version=None if state is SetupState.installed else version("aptum-api"),
    )


def read_app_config(db: Session) -> AppConfigRead:
    installation = SetupRepository(db).get()
    if installation is None:
        return AppConfigRead(installation_name=DEFAULT_INSTALLATION_NAME, multi_accounts=False)
    return AppConfigRead(installation_name=installation.name, multi_accounts=installation.multi_accounts)


def ensure_not_installed() -> None:
    if installation_status.is_installed():
        raise ConflictError(ALREADY_INSTALLED)


def _chosen_url(choice: DatabaseChoice) -> str:
    if choice.mode is DatabaseMode.external:
        return normalize_database_url(choice.url or "")
    url = bundled_database_url()
    if url is None:
        raise InvalidDatabaseUrlError("The integrated database is not available")
    return url


def check_choice(choice: DatabaseChoice) -> DatabaseTestRead:
    try:
        url = _chosen_url(choice)
    except InvalidDatabaseUrlError as exc:
        return failed_test(str(exc))
    result = check_database(url)
    if choice.mode is DatabaseMode.bundled:
        result.warnings.clear()
    return result


def _prepare(url: str) -> None:
    try:
        prepare_database(url)
    except (SQLAlchemyError, CommandError, RuntimeError) as exc:
        cause = getattr(exc, "orig", None) or exc
        logger.error(
            "The database could not be prepared: %s (SQLSTATE %s)", type(cause).__name__, getattr(cause, "sqlstate", None)
        )
        raise AptumError(
            "The database could not be prepared; check that the user can create tables and enable pgvector"
        ) from None


def use_database(choice: DatabaseChoice) -> SetupStatusRead:
    """Test, migrate and only then save, so a failed attempt leaves nothing configured."""
    with _setup_lock:
        ensure_not_installed()
        if database_from_env():
            raise ConflictError("The database is set by DATABASE_URL")
        result = check_choice(choice)
        if not result.ok:
            raise AptumError(result.error or "The connection failed")
        url = _chosen_url(choice)
        _prepare(url)
        try:
            save_connection(url)
        except OSError as exc:
            logger.error("The connection could not be saved in APTUM_DATA_DIR: %s", type(exc).__name__)
            raise AptumError("The connection could not be saved: the data directory is not writable") from None
        reset_engine()
        status = read_status()
        if status.state is SetupState.installed:
            forget_setup_code()
        return status


def install(data: InstallRequest) -> SetupStatusRead:
    with _setup_lock:
        ensure_not_installed()
        url = current_database_url()
        if url is None:
            raise ConflictError("Database required")
        _prepare(url)
        password_hash = hash_password(data.admin.password)
        with SessionLocal() as db:
            try:
                _install(db, data, password_hash)
            except IntegrityError:
                raise ConflictError(ALREADY_INSTALLED) from None
        installation_status.mark_installed()
        forget_setup_code()
        logger.info("Aptum installed")
        return read_status()


def _install(db: Session, data: InstallRequest, password_hash: str) -> None:
    """Everything in one transaction, under a database lock shared with any other API process."""
    setup = SetupRepository(db)
    setup.lock()
    if setup.is_installed():
        raise ConflictError(ALREADY_INSTALLED)
    role = RoleRepository(db).get_by_name(UserRole.admin)
    if role is None:
        raise RuntimeError("Role 'admin' is missing after the roles sync")
    admin, profile = UserService(db).add(data.admin.email, role, password_hash)
    profile.first_name, profile.last_name = data.admin.first_name, data.admin.last_name
    setup.create(data.installation_name, data.multi_accounts)
    if data.install_demo:
        _add_sample_profile(db, admin)
    AuditService(db).record(
        None, AuditAction.user_create, AuditEntity.user, admin.id, {"role": role.name, "via": "setup"}
    )
    db.commit()


def _add_sample_profile(db: Session, admin: User) -> None:
    profile = Profile(user_id=admin.id, name=SAMPLE_PROFILE_NAME, is_default=False)
    db.add(profile)
    db.flush()
    write_cv(db, profile, SAMPLE_CV, created_by=admin.id)
