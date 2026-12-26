from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from math import inf
from threading import RLock, Timer
from time import monotonic
from uuid import UUID, uuid4

from aptum_api.ai.runtime import PausableRun
from aptum_api.core.exceptions import ConflictError, NotFoundError
from aptum_api.modules.cv_import.draft import Entry

LIFETIME = timedelta(minutes=30)
MAX_IMPORTS = 50
MAX_ACTIVE = 10


@dataclass(eq=False)
class PendingImport:
    user_id: int
    cv_id: UUID
    run: PausableRun = field(repr=False)
    id: UUID = field(default_factory=uuid4)
    entries: list[Entry] = field(default_factory=list, repr=False)
    busy: bool = True
    deadline: float = inf
    timer: Timer | None = field(default=None, repr=False)


class ImportStore:
    def __init__(
        self,
        *,
        lifetime: timedelta = LIFETIME,
        max_imports: int = MAX_IMPORTS,
        max_active: int = MAX_ACTIVE,
        clock: Callable[[], float] = monotonic,
    ) -> None:
        self.lifetime = lifetime
        self.max_imports = max_imports
        self.max_active = max_active
        self.clock = clock
        self._imports: dict[UUID, PendingImport] = {}
        self._lock = RLock()

    def __len__(self) -> int:
        with self._lock:
            return len(self._imports)

    def open(self, user_id: int, cv_id: UUID, run: PausableRun) -> PendingImport:
        with self._lock:
            self.remove_expired()
            self._replace_waiting(user_id)
            active = sum(pending.busy for pending in self._imports.values())
            if len(self._imports) >= self.max_imports or active >= self.max_active:
                raise ConflictError("Too many people are importing a CV now; try again in a few minutes")
            pending = PendingImport(user_id, cv_id, run)
            self._imports[pending.id] = pending
            return pending

    def wait_for_review(self, pending: PendingImport, entries: list[Entry]) -> datetime:
        with self._lock:
            pending.entries = entries
            pending.deadline = self.clock() + self.lifetime.total_seconds()
            pending.busy = False
            pending.timer = Timer(self.lifetime.total_seconds(), self.remove_expired)
            pending.timer.daemon = True
            pending.timer.start()
            return datetime.now(UTC) + self.lifetime

    def claim(self, import_id: UUID, user_id: int, cv_id: UUID | None = None) -> PendingImport:
        with self._lock:
            self.remove_expired()
            pending = self._imports.get(import_id)
            if pending is None or pending.user_id != user_id or cv_id not in (None, pending.cv_id):
                raise NotFoundError("Import not found; it may have expired")
            if pending.busy:
                raise ConflictError("This import is already being saved; wait a moment")
            pending.busy = True
            return pending

    def release(self, pending: PendingImport) -> None:
        with self._lock:
            pending.busy = False
            self.remove_expired()

    def remove(self, pending: PendingImport) -> None:
        with self._lock:
            self._imports.pop(pending.id, None)
            if pending.timer is not None:
                pending.timer.cancel()
            pending.entries = []
            pending.run.erase()

    def remove_expired(self) -> None:
        with self._lock:
            now = self.clock()
            for pending in list(self._imports.values()):
                if not pending.busy and pending.deadline <= now:
                    self.remove(pending)

    def clear(self) -> None:
        with self._lock:
            for pending in list(self._imports.values()):
                self.remove(pending)

    def _replace_waiting(self, user_id: int) -> None:
        previous = next((pending for pending in self._imports.values() if pending.user_id == user_id), None)
        if previous is None:
            return
        if previous.busy:
            raise ConflictError("Your previous file is still being read; try again in a couple of minutes")
        self.remove(previous)


imports = ImportStore()
