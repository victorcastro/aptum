from sqlalchemy import exists, select, text
from sqlalchemy.orm import Session

from aptum_api.modules.setup.models import INSTALLATION_ID, Installation
from aptum_api.modules.users.models import User

_LOCK_KEY = 0x41505455_53455455


class SetupRepository:
    """Never commits: the service owns the transaction."""

    def __init__(self, db: Session) -> None:
        self.db = db

    def lock(self) -> None:
        """Until the transaction ends: two installs at once take turns."""
        self.db.execute(text("SELECT pg_advisory_xact_lock(:key)"), {"key": _LOCK_KEY})

    def is_installed(self) -> bool:
        """A database with users counts as installed, even with no settings row."""
        for table, query in (
            ("installation", select(exists().where(Installation.id == INSTALLATION_ID))),
            ("users", select(exists().where(User.id.is_not(None)))),
        ):
            if self.db.scalar(text("SELECT to_regclass(:name) IS NOT NULL"), {"name": table}) and self.db.scalar(query):
                return True
        return False

    def get(self) -> Installation | None:
        return self.db.get(Installation, INSTALLATION_ID)

    def create(self, name: str, multi_accounts: bool) -> None:
        self.db.add(Installation(name=name, multi_accounts=multi_accounts))
