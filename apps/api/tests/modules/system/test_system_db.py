import pytest
import sqlalchemy as sa
from sqlalchemy.orm import Session
from support.postgres import URL, alembic, wipe

from aptum_api.modules.system.repository import SystemRepository

pytestmark = pytest.mark.postgres


def test_database_details_come_from_the_open_connection():
    wipe()
    alembic("upgrade", "head")
    engine = sa.create_engine(URL)
    try:
        with Session(engine) as session:
            details = SystemRepository(session).read_database()
    finally:
        engine.dispose()
    assert (details.host, details.port, details.name) == (engine.url.host, engine.url.port, engine.url.database)
    assert details.migration and details.vector_version and details.size_bytes > 0
