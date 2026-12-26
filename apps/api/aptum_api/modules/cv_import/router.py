from uuid import UUID

from fastapi import APIRouter, Depends, File, UploadFile
from sqlalchemy.orm import Session

from aptum_api.core.dependencies import get_current_user, get_db, get_selected_cv_id
from aptum_api.modules.cv_import.reader import MAX_FILE_BYTES
from aptum_api.modules.cv_import.schemas import CVImportConfirm, CVImportRead
from aptum_api.modules.cv_import.service import CVImportService
from aptum_api.modules.cvs.schemas import CVRead
from aptum_api.modules.users.models import User

router = APIRouter(prefix="/cvs/current/imports", tags=["cv-import"])


@router.post("", response_model=CVImportRead, status_code=201)
def start_cv_import(
    file: UploadFile = File(description="The CV, as PDF or Word (.docx)."),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    cv_id: UUID | None = Depends(get_selected_cv_id),
):
    content = file.file.read(MAX_FILE_BYTES + 1)
    return CVImportService(db, cv_id).start(current_user.id, file.filename or "", content)


@router.post("/{import_id}/confirm", response_model=CVRead)
def confirm_cv_import(
    import_id: UUID,
    data: CVImportConfirm,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    cv_id: UUID | None = Depends(get_selected_cv_id),
):
    return CVImportService(db, cv_id).confirm(current_user.id, import_id, data)


@router.delete("/{import_id}", status_code=204)
def cancel_cv_import(
    import_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    cv_id: UUID | None = Depends(get_selected_cv_id),
) -> None:
    CVImportService(db, cv_id).cancel(current_user.id, import_id)
