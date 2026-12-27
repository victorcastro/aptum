from types import SimpleNamespace

import pytest
from support.factories import FakeSession

from aptum_api.core.dependencies import get_db
from aptum_api.main import app
from aptum_api.modules.audit.repository import AuditRepository


@pytest.fixture
def state(monkeypatch):
    """A fake session for the API, and the audit entries written with it."""
    state = SimpleNamespace(audit=[], session=FakeSession())
    monkeypatch.setattr(AuditRepository, "add", lambda self, entry: state.audit.append(entry))
    app.dependency_overrides[get_db] = lambda: state.session
    yield state
    app.dependency_overrides.clear()
