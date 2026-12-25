from uuid import UUID

from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session

from aptum_api.core.dependencies import get_current_user, get_db
from aptum_api.core.permissions import Permission, require
from aptum_api.modules.profile.profiles_service import ProfilesService
from aptum_api.modules.profile.schemas import (
    ProfileCreate,
    ProfileRename,
    ProfileSummary,
)
from aptum_api.modules.users.models import User

router = APIRouter(prefix="/profiles", tags=["profiles"])


@router.get("", response_model=list[ProfileSummary])
def list_my_profiles(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """The caller's profiles, the default first. Send an `id` as the `X-Aptum-Profile` header to
    work on that profile's CV in `/profile/me`, `/cv` and `/matching`; without it they use the
    default. 401 bad token."""
    return ProfilesService(db).list_for(current_user.id)


@router.post("", response_model=ProfileSummary, status_code=201)
def create_my_profile(
    data: ProfileCreate,
    current_user: User = Depends(require(Permission.profile_manage_multiple)),
    db: Session = Depends(get_db),
):
    """Adds a profile with an empty CV, or with a copy of the one of `source_profile_id`. The copy
    is independent: editing one never changes the other.

    401 bad token; 403 missing permission `profile:manage_multiple`; 404 the source is not one of
    the caller's profiles; 409 repeated name or 5 profiles already; 422 empty or too long name."""
    return ProfilesService(db).create(current_user.id, data)


@router.patch("/{profile_id}", response_model=ProfileSummary)
def rename_my_profile(
    profile_id: UUID,
    data: ProfileRename,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """401 bad token; 404 not one of the caller's profiles; 409 repeated name; 422 empty or too long name."""
    return ProfilesService(db).rename(current_user.id, profile_id, data)


@router.put("/{profile_id}/default", response_model=ProfileSummary)
def set_my_default_profile(
    profile_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Makes it the profile used when no `X-Aptum-Profile` header is sent.

    401 bad token; 404 not one of the caller's profiles."""
    return ProfilesService(db).set_default(current_user.id, profile_id)


@router.delete("/{profile_id}", status_code=204)
def delete_my_profile(
    profile_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    """Deletes the profile and its whole CV for good.

    401 bad token; 404 not one of the caller's profiles; 409 it is the default."""
    ProfilesService(db).delete(current_user.id, profile_id)
    return Response(status_code=204)
