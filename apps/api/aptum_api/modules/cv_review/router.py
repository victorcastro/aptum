from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from aptum_api.core.dependencies import get_current_user, get_db, get_selected_cv_id
from aptum_api.modules.cv_review.schemas import (
    ReviewAnalysisCreate,
    ReviewAnalysisRead,
    ReviewRead,
)
from aptum_api.modules.cv_review.service import CVReviewService
from aptum_api.modules.users.models import User

router = APIRouter(prefix="/cvs/current/review", tags=["cv-review"])


@router.get("", response_model=ReviewRead)
def get_cv_review(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    cv_id: UUID | None = Depends(get_selected_cv_id),
):
    return CVReviewService(db, cv_id).review(current_user.id)


@router.post("/analysis", response_model=ReviewAnalysisRead)
def analyse_cv(
    data: ReviewAnalysisCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    cv_id: UUID | None = Depends(get_selected_cv_id),
):
    return CVReviewService(db, cv_id).analyse(current_user.id, data)


@router.delete("/analysis", status_code=204)
def cancel_cv_analysis(current_user: User = Depends(get_current_user)) -> None:
    CVReviewService.cancel(current_user.id)
