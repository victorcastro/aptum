"""The search and the list of companies, with what the caller may edit. Stubbed repositories."""

from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from support.factories import actor

from aptum_api.core.dependencies import get_db, get_signed_in_user
from aptum_api.main import app
from aptum_api.modules.companies.models import Company
from aptum_api.modules.companies.repository import CompanyRepository


def make_user(role: str = "user", user_id: int = 1, **fields) -> SimpleNamespace:
    return actor(role, user_id, **fields)


@pytest.fixture
def client_as():
    app.dependency_overrides[get_db] = lambda: None

    def factory(user: SimpleNamespace) -> TestClient:
        app.dependency_overrides[get_signed_in_user] = lambda: user
        return TestClient(app)

    yield factory
    app.dependency_overrides.clear()


@pytest.fixture
def catalog(monkeypatch):
    """Three companies: 10 created by user 1 and unused, 11 created by user 1 and used, 12 by someone else."""
    companies = [
        Company(id=10, name="Mine Free", normalized_name="mine free", is_consultancy=False, created_by_user_id=1),
        Company(id=11, name="Mine Used", normalized_name="mine used", is_consultancy=False, created_by_user_id=1),
        Company(id=12, name="Other", normalized_name="other", is_consultancy=False, created_by_user_id=2),
    ]
    calls = []

    def used_ids(self, ids):
        calls.append(list(ids))
        return {11}

    monkeypatch.setattr(CompanyRepository, "search", lambda self, query, limit: companies)
    monkeypatch.setattr(CompanyRepository, "used_ids", used_ids)
    return calls


def test_search_computes_can_edit_with_one_in_use_query(client_as, catalog):
    body = client_as(make_user()).get("/companies", params={"q": "m"}).json()
    assert {row["id"]: row["can_edit"] for row in body} == {10: True, 11: False, 12: False}
    assert catalog == [[10, 11, 12]]


def test_moderator_can_edit_every_result(client_as, catalog):
    body = client_as(make_user("moderator", 9)).get("/companies", params={"q": "m"}).json()
    assert all(row["can_edit"] for row in body)



def test_any_user_lists_the_catalog_without_a_query(client_as, catalog, monkeypatch):
    pages = []
    monkeypatch.setattr(
        CompanyRepository, "list_page", lambda self, limit, offset: pages.append((limit, offset)) or []
    )
    response = client_as(make_user()).get("/companies", params={"offset": 100})
    assert response.status_code == 200
    assert pages == [(100, 100)]
