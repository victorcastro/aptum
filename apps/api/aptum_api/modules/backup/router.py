from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from aptum_api.core.dependencies import get_current_user, get_db
from aptum_api.modules.backup.schemas import (
    BackupExportRequest,
    BackupFile,
    BackupPreview,
    BackupRestoreRequest,
)
from aptum_api.modules.backup.service import BackupService
from aptum_api.modules.profile.schemas import ProfileSummary
from aptum_api.modules.users.models import User

router = APIRouter(prefix="/backup", tags=["backup"])


@router.post("/export", response_model=BackupFile)
def export_my_backup(
    data: BackupExportRequest, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    """The chosen profiles with their whole CVs, hidden entries included, to save as a file. It has no
    login email, password, role or sessions.

    401 bad token; 404 one is not the caller's profile."""
    return BackupService(db).export(current_user.id, data.profile_ids)


@router.post("/preview", response_model=BackupPreview)
def preview_my_backup(
    data: BackupFile, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    """What the file has and what restoring it needs. Changes nothing.

    400 a language or level that this installation does not have; 401 bad token; 422 not a valid backup."""
    return BackupService(db).preview(current_user, data)


@router.post("/restore", response_model=list[ProfileSummary])
def restore_my_backup(
    data: BackupRestoreRequest, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    """Adds or replaces the chosen profiles, all or none, and returns the caller's profiles. A replaced
    profile loses its whole CV, and keeps its id and whether it is the default. Missing companies and
    skills are created; existing ones never change.

    400 a missing degree without an equivalent, or a profile chosen twice; 401 bad token; 403 missing
    permission `profile:manage_multiple` to add; 404 not one of the caller's profiles, or an unknown
    degree; 409 repeated name or more than 5 profiles; 422 not a valid backup."""
    return BackupService(db).restore(current_user, data)
