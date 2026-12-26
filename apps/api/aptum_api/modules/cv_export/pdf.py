from aptum_api.modules.cv_export.ats.pipeline import generate_ats_cv
from aptum_api.modules.cvs.models import CV


def render_cv_pdf(cv: CV) -> bytes:
    """The default CV download: the ATS PDF."""
    return generate_ats_cv(cv).pdf
