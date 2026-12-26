from logging.config import fileConfig

from alembic import context
from sqlalchemy import create_engine, pool

from aptum_api.db.base import Base
from aptum_api.db.connection import current_database_url
from aptum_api.modules.ai_settings import models as _ai_settings  # noqa: F401
from aptum_api.modules.audit import models as _audit  # noqa: F401
from aptum_api.modules.auth import models as _auth  # noqa: F401
from aptum_api.modules.commons import models as _commons  # noqa: F401
from aptum_api.modules.companies import models as _companies  # noqa: F401
from aptum_api.modules.profile import models as _profile  # noqa: F401
from aptum_api.modules.roles import models as _roles  # noqa: F401
from aptum_api.modules.setup import models as _setup  # noqa: F401
from aptum_api.modules.skills import models as _skills  # noqa: F401
from aptum_api.modules.users import models as _users  # noqa: F401

config = context.config
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata
database_url = config.attributes.get("database_url") or current_database_url()
if database_url is None:
    raise SystemExit("No database configured: set DATABASE_URL")


def run_migrations_offline() -> None:
    context.configure(
        url=database_url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        compare_type=True,
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    connectable = create_engine(database_url, poolclass=pool.NullPool)
    with connectable.connect() as connection:
        context.configure(
            connection=connection, target_metadata=target_metadata, compare_type=True
        )
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
