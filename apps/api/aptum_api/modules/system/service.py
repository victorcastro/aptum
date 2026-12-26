import logging
import os
import platform
import shutil
import socket
from datetime import UTC, datetime
from importlib.metadata import version

from sqlalchemy.orm import Session

from aptum_api.core.config import get_settings
from aptum_api.modules.setup.repository import SetupRepository
from aptum_api.modules.system.repository import SystemRepository
from aptum_api.modules.system.schemas import ServerRead, StorageRead, SystemInfoRead

logger = logging.getLogger(__name__)

STARTED_AT = datetime.now(UTC)


def _operating_system() -> str:
    try:
        return platform.freedesktop_os_release()["PRETTY_NAME"]
    except (OSError, KeyError):
        return platform.system()


def _memory_bytes() -> int | None:
    try:
        return os.sysconf("SC_PAGE_SIZE") * os.sysconf("SC_PHYS_PAGES")
    except (OSError, ValueError):
        return None


def read_server() -> ServerRead:
    return ServerRead(
        hostname=socket.gethostname(),
        operating_system=_operating_system(),
        kernel=platform.release(),
        architecture=platform.machine(),
        python_version=platform.python_version(),
        cpu_count=os.cpu_count(),
        memory_bytes=_memory_bytes(),
        environment=get_settings().environment,
        started_at=STARTED_AT,
    )


def read_storage() -> StorageRead | None:
    path = get_settings().aptum_data_dir
    try:
        usage = shutil.disk_usage(path)
    except OSError as exc:
        logger.warning("The data directory cannot be read: %s", type(exc).__name__)
        return None
    return StorageRead(path=str(path), total_bytes=usage.total, used_bytes=usage.used, free_bytes=usage.free)


class SystemService:
    def __init__(self, db: Session) -> None:
        self.db = db

    def read(self) -> SystemInfoRead:
        installation = SetupRepository(self.db).get()
        return SystemInfoRead(
            installation_name=installation.name if installation else None,
            installed_at=installation.created_at if installation else None,
            api_version=version("aptum-api"),
            server=read_server(),
            storage=read_storage(),
            database=SystemRepository(self.db).read_database(),
        )
