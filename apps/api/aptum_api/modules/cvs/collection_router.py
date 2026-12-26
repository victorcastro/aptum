from uuid import UUID

from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session

from aptum_api.core.dependencies import get_current_user, get_db
from aptum_api.core.permissions import Permission, require
from aptum_api.modules.cvs.collection_service import CVCollectionService
from aptum_api.modules.cvs.schemas import (
    CVCreate,
    CVRename,
    CVSummary,
)
from aptum_api.modules.users.models import User

router = APIRouter(prefix="/cvs", tags=["cvs"])


@router.get("", response_model=list[CVSummary])
def list_my_cvs(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """The caller's CVs, the default first. Send an `id` as the `X-Aptum-CV` header to
    work on that CV in `/cvs/current`; without it that is the default. 401 bad token."""
    return CVCollectionService(db).list_for(current_user.id)


@router.post("", response_model=CVSummary, status_code=201)
def create_my_cv(
    data: CVCreate,
    current_user: User = Depends(require(Permission.cv_manage_multiple)),
    db: Session = Depends(get_db),
):
    """Adds an empty CV, or a copy of `source_cv_id`. The copy
    is independent: editing one never changes the other.

    401 bad token; 403 missing permission `cv:manage_multiple`; 404 the source is not one of
    the caller's CVs; 409 repeated name or 5 CVs already; 422 empty or too long name."""
    return CVCollectionService(db).create(current_user.id, data)


@router.patch("/{cv_id}", response_model=CVSummary)
def rename_my_cv(
    cv_id: UUID,
    data: CVRename,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """401 bad token; 404 not one of the caller's CVs; 409 repeated name; 422 empty or too long name."""
    return CVCollectionService(db).rename(current_user.id, cv_id, data)


@router.put("/{cv_id}/default", response_model=CVSummary)
def set_my_default_cv(
    cv_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Makes it the CV used when no `X-Aptum-CV` header is sent.

    401 bad token; 404 not one of the caller's CVs."""
    return CVCollectionService(db).set_default(current_user.id, cv_id)


@router.delete("/{cv_id}", status_code=204)
def delete_my_cv(
    cv_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    """Deletes the CV and everything in it for good.

    401 bad token; 404 not one of the caller's CVs; 409 it is the default."""
    CVCollectionService(db).delete(current_user.id, cv_id)
    return Response(status_code=204)
