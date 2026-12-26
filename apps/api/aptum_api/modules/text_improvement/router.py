from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from aptum_api.core.dependencies import get_current_user, get_db, get_selected_cv_id
from aptum_api.modules.text_improvement.schemas import (
    TextImprovementAnswers,
    TextImprovementCreate,
    TextImprovementRead,
)
from aptum_api.modules.text_improvement.service import TextImprovementService
from aptum_api.modules.users.models import User

router = APIRouter(prefix="/cvs/current/text-improvements", tags=["text-improvement"])


@router.post("", response_model=TextImprovementRead)
def start_text_improvement(
    data: TextImprovementCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    cv_id: UUID | None = Depends(get_selected_cv_id),
):
    return TextImprovementService(db, cv_id).start(current_user.id, data)


@router.post("/{improvement_id}/answers", response_model=TextImprovementRead)
def answer_text_improvement(
    improvement_id: UUID,
    data: TextImprovementAnswers,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    cv_id: UUID | None = Depends(get_selected_cv_id),
):
    return TextImprovementService(db, cv_id).answer(current_user.id, improvement_id, data)


@router.delete("/{improvement_id}", status_code=204)
def discard_text_improvement(
    improvement_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    cv_id: UUID | None = Depends(get_selected_cv_id),
) -> None:
    TextImprovementService(db, cv_id).discard(current_user.id, improvement_id)
