"""Moderation of the shared companies and industries. Stubbed repositories."""

import pytest
from support.api import as_role, unique_violation

from aptum_api.modules.companies.models import Company, Industry
from aptum_api.modules.companies.repository import CompanyRepository


@pytest.fixture
def industries(monkeypatch):
    rows = [Industry(id=1, name="Banking", slug="banking"), Industry(id=2, name="Information Technology and Services", slug="information-technology-services")]
    monkeypatch.setattr(CompanyRepository, "list_industries", lambda self: rows)
    monkeypatch.setattr(CompanyRepository, "get_industry", lambda self, i: next((r for r in rows if r.id == i), None))

    def create_industry(self, name, slug):
        industry = Industry(id=50, name=name, slug=slug)
        rows.append(industry)
        return industry

    monkeypatch.setattr(CompanyRepository, "create_industry", create_industry)
    return rows


def test_moderator_creates_an_industry(state, industries):
    response = as_role("moderator").post("/companies/industries", json={"name": "Quantum Computing"})
    assert response.status_code == 201
    assert response.json() == {"id": 50, "name": "Quantum Computing", "slug": "quantum-computing"}
    assert state.audit[0].action == "industry.create" and state.session.commits == 1


@pytest.mark.parametrize("name", ["banking", "  BANKING ", "information technology and services"])
def test_industry_name_clash_is_409(state, industries, name):
    assert as_role("moderator").post("/companies/industries", json={"name": name}).status_code == 409
    assert state.audit == []


def test_industry_rename_is_audited(state, industries):
    response = as_role("admin").patch("/companies/industries/1", json={"name": "Banking & Finance"})
    assert response.json() == {"id": 1, "name": "Banking & Finance", "slug": "banking-finance"}
    assert state.audit[0].changes["name"] == {"before": "Banking", "after": "Banking & Finance"}


def test_industry_rename_to_same_name_is_a_noop(state, industries):
    assert as_role("admin").patch("/companies/industries/1", json={"name": "Banking"}).status_code == 200
    assert state.audit == [] and state.session.commits == 0


def test_users_cannot_manage_industries(state, industries):
    assert as_role("user").post("/companies/industries", json={"name": "Retail"}).status_code == 403
    assert as_role("user").patch("/companies/industries/1", json={"name": "Retail"}).status_code == 403


@pytest.fixture
def companies(monkeypatch):
    rows = {
        1: Company(id=1, name="NTT Data", normalized_name="ntt data", is_consultancy=True),
        2: Company(id=2, name="NTT DATA SA", normalized_name="ntt data sa", is_consultancy=True),
        3: Company(id=3, name="Unused", normalized_name="unused", is_consultancy=False),
    }
    deleted = []
    monkeypatch.setattr(CompanyRepository, "get", lambda self, i: rows.get(i))
    monkeypatch.setattr(CompanyRepository, "lock_pair", lambda self, a, b: {i: rows[i] for i in (a, b) if i in rows})
    monkeypatch.setattr(
        CompanyRepository,
        "repoint_experiences",
        lambda self, source, target: {"employer": 2, "client": 1, "client_cleared": 1},
    )
    monkeypatch.setattr(CompanyRepository, "used_ids", lambda self, ids: {i for i in ids if i in (1, 2)})
    monkeypatch.setattr(CompanyRepository, "delete", lambda self, company: deleted.append(company.id))
    return deleted


def test_admin_merges_a_duplicate(state, companies):
    response = as_role("admin").post("/companies/2/merge", json={"target_id": 1})
    assert response.status_code == 200 and response.json()["id"] == 1 and response.json()["can_edit"] is True
    assert companies == [2] and state.session.commits == 1
    [entry] = state.audit
    assert (entry.action, entry.entity_id) == ("company.merge", 2)
    assert entry.changes["merged_into"] == 1
    assert entry.changes["experiences"] == {"employer": 2, "client": 1, "client_cleared": 1}
    assert entry.changes["deleted"]["name"] == "NTT DATA SA"


@pytest.mark.parametrize(("path", "body", "status"), [("/companies/1/merge", {"target_id": 1}, 409), ("/companies/2/merge", {"target_id": 99}, 404)])
def test_merge_errors(state, companies, path, body, status):
    assert as_role("admin").post(path, json=body).status_code == status
    assert companies == [] and state.audit == []


def test_moderator_cannot_merge(state, companies):
    assert as_role("moderator").post("/companies/2/merge", json={"target_id": 1}).status_code == 403


def test_moderator_deletes_an_unused_company(state, companies):
    response = as_role("moderator").delete("/companies/3")
    assert response.status_code == 204 and response.content == b""
    assert companies == [3] and state.audit[0].action == "company.delete"


def test_deleting_a_used_company_is_409(state, companies):
    response = as_role("admin").delete("/companies/1")
    assert response.status_code == 409 and "merge it instead" in response.json()["detail"]
    assert companies == [] and state.audit == []


def test_users_cannot_delete_companies(state, companies):
    assert as_role("user").delete("/companies/3").status_code == 403


def test_concurrent_company_rename_to_the_same_name_is_409(state, companies, monkeypatch):
    monkeypatch.setattr(CompanyRepository, "get_by_normalized_name", lambda self, name: None)
    state.session.fail_commit = unique_violation()
    response = as_role("admin").patch("/companies/3", json={"name": "Contoso"})
    assert response.status_code == 409 and state.session.rollbacks == 1


def test_company_created_meanwhile_by_someone_else_is_returned(state, monkeypatch):
    theirs = Company(id=8, name="Contoso", normalized_name="contoso", is_consultancy=False)
    lookups = iter([None, theirs])
    monkeypatch.setattr(CompanyRepository, "get_by_normalized_name", lambda self, name: next(lookups))
    monkeypatch.setattr(CompanyRepository, "create", lambda self, **fields: Company(**fields))
    monkeypatch.setattr(CompanyRepository, "used_ids", lambda self, ids: set())
    state.session.fail_commit = unique_violation()
    response = as_role("user").post("/companies", json={"name": "Contoso", "is_consultancy": False})
    assert response.status_code == 201 and response.json()["id"] == 8
    assert state.session.rollbacks == 1
