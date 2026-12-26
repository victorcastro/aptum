from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from aptum_api.core.dependencies import get_db
from aptum_api.core.permissions import Permission, require
from aptum_api.modules.system.schemas import SystemInfoRead
from aptum_api.modules.system.service import SystemService

router = APIRouter(prefix="/admin/system", tags=["admin"])


@router.get("", dependencies=[Depends(require(Permission.system_read))])
def read_system_info(db: Session = Depends(get_db)) -> SystemInfoRead:
    """Versions, server, disk and database of this installation. Needs `system:read`.

    401 bad token; 403 missing permission."""
    return SystemService(db).read()
