"""What every route must do: ask for a session, and honour the header that chooses the CV."""

from aptum_api.core.dependencies import (
    get_current_session,
    get_current_user,
    get_signed_in_user,
)
from aptum_api.main import app


def _dependencies(dependant) -> set:
    return {dependant.call} | {call for child in dependant.dependencies for call in _dependencies(child)}


def _api_routes(routes):
    for route in routes:
        if hasattr(route, "dependant"):
            yield route
        elif hasattr(route, "original_router"):
            yield from _api_routes(route.original_router.routes)


def test_only_the_documented_endpoints_skip_the_forced_change_or_the_login():
    public, exempt = set(), set()
    routes = list(_api_routes(app.routes))
    assert len(routes) > 50
    for route in routes:
        calls = _dependencies(route.dependant)
        if get_current_session not in calls:
            public.add(route.path)
        elif get_current_user not in calls:
            assert get_signed_in_user in calls or get_current_session in calls
            exempt.add(route.path)
    assert exempt == {"/users/me", "/auth/logout", "/users/me/password", "/users/me/sessions/revoke"}
    assert public == {
        "/health", "/docs", "/auth/login", "/app-config", "/setup/status", "/setup/verify-code",
        "/setup/database/test", "/setup/database", "/setup/install",
        "/commons/countries", "/commons/degrees", "/commons/languages", "/commons/language-levels",
    }  # fmt: skip


def test_every_cv_route_honours_the_header():
    """A route that forgets it would silently work on the default CV."""
    from aptum_api.core.dependencies import get_selected_cv_id
    from aptum_api.modules.cv_export.router import router as export
    from aptum_api.modules.cvs.router import router as current
    from aptum_api.modules.skill_categories.router import router as categories
    from aptum_api.modules.text_improvement.router import router as improvements

    for router in (current, export, categories, improvements):
        for route in router.routes:
            assert get_selected_cv_id in {d.call for d in route.dependant.dependencies}, route.path
