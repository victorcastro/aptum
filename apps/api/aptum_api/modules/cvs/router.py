from uuid import UUID

from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session

from aptum_api.core.dependencies import (
    get_current_user,
    get_db,
    get_selected_cv_id,
)
from aptum_api.modules.cvs.models import (
    Certification,
    CVLanguage,
    CVSkill,
    Education,
    Project,
)
from aptum_api.modules.cvs.schemas import (
    CertificationCreate,
    CertificationRead,
    CertificationUpdate,
    CVRead,
    CVSkillCreate,
    CVSkillOrder,
    CVSkillRead,
    CVSkillsGrouped,
    CVSkillUpdate,
    CVUpdate,
    EducationCreate,
    EducationRead,
    EducationUpdate,
    ExperienceCreate,
    ExperienceRead,
    ExperienceUpdate,
    LanguageCreate,
    LanguageRead,
    LanguageUpdate,
    ProjectCreate,
    ProjectOrder,
    ProjectRead,
    ProjectUpdate,
)
from aptum_api.modules.cvs.service import CVService
from aptum_api.modules.users.models import User

router = APIRouter(prefix="/cvs/current", tags=["cvs"])


@router.get("", response_model=CVRead)
def read_my_cv(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    cv_id: UUID | None = Depends(get_selected_cv_id),
):
    return CVService(db, cv_id).get_or_create(current_user.id)


@router.patch("", response_model=CVRead)
def update_my_cv(
    data: CVUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    cv_id: UUID | None = Depends(get_selected_cv_id),
):
    return CVService(db, cv_id).update(current_user.id, data)


@router.get("/experiences", response_model=list[ExperienceRead])
def list_experiences(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    cv_id: UUID | None = Depends(get_selected_cv_id),
):
    return CVService(db, cv_id).list_experiences(current_user.id)


@router.post("/experiences", response_model=ExperienceRead, status_code=201)
def add_experience(
    data: ExperienceCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    cv_id: UUID | None = Depends(get_selected_cv_id),
):
    return CVService(db, cv_id).add_experience(current_user.id, data)


@router.patch("/experiences/{experience_id}", response_model=ExperienceRead)
def update_experience(
    experience_id: int,
    data: ExperienceUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    cv_id: UUID | None = Depends(get_selected_cv_id),
):
    return CVService(db, cv_id).update_experience(current_user.id, experience_id, data)


@router.delete("/experiences/{experience_id}", status_code=204)
def delete_experience(
    experience_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    cv_id: UUID | None = Depends(get_selected_cv_id),
) -> Response:
    CVService(db, cv_id).delete_experience(current_user.id, experience_id)
    return Response(status_code=204)


@router.get("/educations", response_model=list[EducationRead])
def list_educations(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    cv_id: UUID | None = Depends(get_selected_cv_id),
):
    return CVService(db, cv_id).list_rows(current_user.id, Education)


@router.post("/educations", response_model=EducationRead, status_code=201)
def add_education(
    data: EducationCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    cv_id: UUID | None = Depends(get_selected_cv_id),
):
    return CVService(db, cv_id).add_row(current_user.id, Education, data)


@router.patch("/educations/{education_id}", response_model=EducationRead)
def update_education(
    education_id: int,
    data: EducationUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    cv_id: UUID | None = Depends(get_selected_cv_id),
):
    return CVService(db, cv_id).update_row(current_user.id, Education, education_id, data)


@router.delete("/educations/{education_id}", status_code=204)
def delete_education(
    education_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    cv_id: UUID | None = Depends(get_selected_cv_id),
) -> Response:
    CVService(db, cv_id).delete_row(current_user.id, Education, education_id)
    return Response(status_code=204)


@router.get("/certifications", response_model=list[CertificationRead])
def list_certifications(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    cv_id: UUID | None = Depends(get_selected_cv_id),
):
    return CVService(db, cv_id).list_rows(current_user.id, Certification)


@router.post("/certifications", response_model=CertificationRead, status_code=201)
def add_certification(
    data: CertificationCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    cv_id: UUID | None = Depends(get_selected_cv_id),
):
    return CVService(db, cv_id).add_row(current_user.id, Certification, data)


@router.patch("/certifications/{certification_id}", response_model=CertificationRead)
def update_certification(
    certification_id: int,
    data: CertificationUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    cv_id: UUID | None = Depends(get_selected_cv_id),
):
    return CVService(db, cv_id).update_row(current_user.id, Certification, certification_id, data)


@router.delete("/certifications/{certification_id}", status_code=204)
def delete_certification(
    certification_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    cv_id: UUID | None = Depends(get_selected_cv_id),
) -> Response:
    CVService(db, cv_id).delete_row(current_user.id, Certification, certification_id)
    return Response(status_code=204)


@router.get("/projects", response_model=list[ProjectRead])
def list_projects(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    cv_id: UUID | None = Depends(get_selected_cv_id),
):
    return CVService(db, cv_id).list_rows(current_user.id, Project)


@router.put("/projects/order", response_model=list[ProjectRead])
def reorder_projects(
    data: ProjectOrder,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    cv_id: UUID | None = Depends(get_selected_cv_id),
):
    """Sets the print order of the projects. `ids` must list every project of the CV exactly
    once, hidden ones included. Returns the projects in the new order.

    400 ids repeated, missing or not in the CV; 401 bad token; 404 no CV; 422 empty ids."""
    return CVService(db, cv_id).reorder_projects(current_user.id, data)


@router.post("/projects", response_model=ProjectRead, status_code=201)
def add_project(
    data: ProjectCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    cv_id: UUID | None = Depends(get_selected_cv_id),
):
    return CVService(db, cv_id).add_row(current_user.id, Project, data)


@router.patch("/projects/{project_id}", response_model=ProjectRead)
def update_project(
    project_id: int,
    data: ProjectUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    cv_id: UUID | None = Depends(get_selected_cv_id),
):
    return CVService(db, cv_id).update_row(current_user.id, Project, project_id, data)


@router.delete("/projects/{project_id}", status_code=204)
def delete_project(
    project_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    cv_id: UUID | None = Depends(get_selected_cv_id),
) -> Response:
    CVService(db, cv_id).delete_row(current_user.id, Project, project_id)
    return Response(status_code=204)


@router.get("/languages", response_model=list[LanguageRead])
def list_languages(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    cv_id: UUID | None = Depends(get_selected_cv_id),
):
    return CVService(db, cv_id).list_rows(current_user.id, CVLanguage)


@router.post("/languages", response_model=LanguageRead, status_code=201)
def add_language(
    data: LanguageCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    cv_id: UUID | None = Depends(get_selected_cv_id),
):
    return CVService(db, cv_id).add_row(current_user.id, CVLanguage, data)


@router.patch("/languages/{language_id}", response_model=LanguageRead)
def update_language(
    language_id: int,
    data: LanguageUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    cv_id: UUID | None = Depends(get_selected_cv_id),
):
    return CVService(db, cv_id).update_row(current_user.id, CVLanguage, language_id, data)


@router.delete("/languages/{language_id}", status_code=204)
def delete_language(
    language_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    cv_id: UUID | None = Depends(get_selected_cv_id),
) -> Response:
    CVService(db, cv_id).delete_row(current_user.id, CVLanguage, language_id)
    return Response(status_code=204)


@router.get("/skills", response_model=list[CVSkillRead])
def list_skills(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    cv_id: UUID | None = Depends(get_selected_cv_id),
):
    return CVService(db, cv_id).list_rows(current_user.id, CVSkill)


@router.get("/skills/grouped", response_model=CVSkillsGrouped)
def list_skills_grouped(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    cv_id: UUID | None = Depends(get_selected_cv_id),
):
    return CVService(db, cv_id).list_skills_grouped(current_user.id)


@router.put("/skills/order", response_model=CVSkillsGrouped)
def reorder_skills(
    data: CVSkillOrder,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    cv_id: UUID | None = Depends(get_selected_cv_id),
):
    """Sets the print order of the skills inside one CV group (`category_id`, null is `Other`).
    `ids` must list every CV skill of that group exactly once. Returns the grouped list.

    400 ids repeated, missing or not in that group; 401 bad token; 404 no CV or unknown
    category; 422 empty ids."""
    return CVService(db, cv_id).reorder_skills(current_user.id, data)


@router.post("/skills", response_model=CVSkillRead, status_code=201)
def add_skill(
    data: CVSkillCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    cv_id: UUID | None = Depends(get_selected_cv_id),
):
    return CVService(db, cv_id).add_row(current_user.id, CVSkill, data)


@router.patch("/skills/{cv_skill_id}", response_model=CVSkillRead)
def update_skill(
    cv_skill_id: int,
    data: CVSkillUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    cv_id: UUID | None = Depends(get_selected_cv_id),
):
    return CVService(db, cv_id).update_row(current_user.id, CVSkill, cv_skill_id, data)


@router.delete("/skills/{cv_skill_id}", status_code=204)
def delete_skill(
    cv_skill_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    cv_id: UUID | None = Depends(get_selected_cv_id),
) -> Response:
    CVService(db, cv_id).delete_row(current_user.id, CVSkill, cv_skill_id)
    return Response(status_code=204)
