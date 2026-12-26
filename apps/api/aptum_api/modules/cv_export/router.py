from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from aptum_api.core.dependencies import (
    get_current_user,
    get_db,
    get_selected_cv_id,
)
from aptum_api.modules.cv_export.schemas import (
    ATSGenerateRequest,
    ATSReport,
    CVMarkdownOut,
    CVSettingsRead,
    CVSettingsUpdate,
    CVTemplateOut,
)
from aptum_api.modules.cv_export.service import CVExportService
from aptum_api.modules.users.models import User

router = APIRouter(prefix="/cvs/current/export", tags=["cv-export"])

_DOCX_MEDIA_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

_PDF_RESPONSE = {
    200: {
        "description": "CV as a PDF file",
        "content": {"application/pdf": {"schema": {"type": "string", "format": "binary"}}},
    }
}


def _pdf(content: bytes, filename: str) -> Response:
    return Response(
        content=content,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/templates", response_model=list[CVTemplateOut])
def list_cv_templates(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    cv_id: UUID | None = Depends(get_selected_cv_id),
):
    return CVExportService(db, cv_id).list_templates(current_user.id)


@router.get("/settings", response_model=CVSettingsRead)
def read_cv_settings(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    cv_id: UUID | None = Depends(get_selected_cv_id),
):
    return CVExportService(db, cv_id).get_settings(current_user.id)


@router.patch("/settings", response_model=CVSettingsRead)
def update_cv_settings(
    data: CVSettingsUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    cv_id: UUID | None = Depends(get_selected_cv_id),
):
    return CVExportService(db, cv_id).update_settings(current_user.id, data)


@router.delete("/settings", status_code=204)
def reset_cv_settings(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    cv_id: UUID | None = Depends(get_selected_cv_id),
) -> None:
    CVExportService(db, cv_id).reset_settings(current_user.id)


@router.get(
    "",
    response_class=Response,
    responses={
        200: {
            "description": "CV as a PDF file, or as an editable Word file with format=docx",
            "content": {
                "application/pdf": {"schema": {"type": "string", "format": "binary"}},
                _DOCX_MEDIA_TYPE: {"schema": {"type": "string", "format": "binary"}},
            },
        }
    },
)
def export_cv(
    template: str | None = Query(default=None, description="Template for this download only (PDF)"),
    format: Literal["pdf", "docx"] = Query(default="pdf", description="docx ignores template"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    cv_id: UUID | None = Depends(get_selected_cv_id),
) -> Response:
    service = CVExportService(db, cv_id)
    if format == "docx":
        content, filename = service.export_docx(current_user.id)
        media_type = _DOCX_MEDIA_TYPE
    else:
        content, filename = service.export_pdf(current_user.id, template)
        media_type = "application/pdf"
    return Response(
        content=content,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/markdown", response_model=CVMarkdownOut)
def export_cv_markdown(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    cv_id: UUID | None = Depends(get_selected_cv_id),
) -> CVMarkdownOut:
    """The complete CV as Markdown text, to show, copy or download as `.md` and hand to another AI agent."""
    content, filename = CVExportService(db, cv_id).export_markdown(current_user.id)
    return CVMarkdownOut(filename=filename, content=content)


@router.post(
    "/ats",
    response_class=Response,
    responses=_PDF_RESPONSE,
)
def export_ats_cv(
    data: ATSGenerateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    cv_id: UUID | None = Depends(get_selected_cv_id),
) -> Response:
    """ATS-friendly PDF, optionally tailored to `job_description`."""
    result, filename = CVExportService(db, cv_id).generate_ats(current_user.id, data.job_description)
    return _pdf(result.pdf, filename)


@router.post("/ats/report", response_model=ATSReport)
def ats_cv_report(
    data: ATSGenerateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    cv_id: UUID | None = Depends(get_selected_cv_id),
) -> ATSReport:
    """Report for the same CV that POST /cvs/current/export/ats renders with the same body: warnings
    (missing metrics, removed duplicates/filler, trimming), fidelity issues, years of
    experience, selected skills and, with `job_description`, the keyword coverage."""
    service = CVExportService(db, cv_id)
    result, _ = service.generate_ats(current_user.id, data.job_description)
    return service.report(result)
