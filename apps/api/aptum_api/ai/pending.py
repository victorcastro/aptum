from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from math import inf
from threading import RLock, Timer
from time import monotonic
from uuid import UUID, uuid4

from aptum_api.ai.runtime import PausableRun
from aptum_api.core.exceptions import ConflictError, NotFoundError

LIFETIME = timedelta(minutes=30)
MAX_RUNS = 50
MAX_ACTIVE = 10


@dataclass(frozen=True)
class PendingMessages:
    too_many: str
    not_found: str
    already_answering: str
    still_starting: str
    abandoned: str = ""


class RunAbandonedError(Exception):
    pass


@dataclass(eq=False)
class PendingRun[P]:
    user_id: int
    subject_id: UUID
    run: PausableRun = field(repr=False)
    id: UUID = field(default_factory=uuid4)
    payload: P | None = field(default=None, repr=False)
    busy: bool = True
    abandoned: bool = False
    deadline: float = inf
    timer: Timer | None = field(default=None, repr=False)

    def check_not_abandoned(self) -> None:
        if self.abandoned:
            raise RunAbandonedError


class PendingStore[P]:
    def __init__(
        self,
        messages: PendingMessages,
        *,
        lifetime: timedelta = LIFETIME,
        max_runs: int = MAX_RUNS,
        max_active: int = MAX_ACTIVE,
        max_abandoned_per_user: int = 0,
        clock: Callable[[], float] = monotonic,
    ) -> None:
        self.messages = messages
        self.lifetime = lifetime
        self.max_runs = max_runs
        self.max_active = max_active
        self.max_abandoned_per_user = max_abandoned_per_user
        self.clock = clock
        self._runs: dict[UUID, PendingRun[P]] = {}
        self._lock = RLock()

    def __len__(self) -> int:
        with self._lock:
            return len(self._runs)

    def open(self, user_id: int, subject_id: UUID, run: PausableRun) -> PendingRun[P]:
        with self._lock:
            self.remove_expired()
            if self._abandoned_by(user_id) > self.max_abandoned_per_user:
                raise ConflictError(self.messages.still_starting)
            self._replace_waiting(user_id)
            active = sum(pending.busy for pending in self._runs.values())
            if len(self._runs) >= self.max_runs or active >= self.max_active:
                raise ConflictError(self.messages.too_many)
            pending = PendingRun[P](user_id, subject_id, run)
            self._runs[pending.id] = pending
            return pending

    def wait_for_user(self, pending: PendingRun[P], payload: P) -> datetime:
        with self._lock:
            self._refuse_abandoned(pending)
            pending.payload = payload
            pending.deadline = self.clock() + self.lifetime.total_seconds()
            pending.busy = False
            pending.timer = Timer(self.lifetime.total_seconds(), self.remove_expired)
            pending.timer.daemon = True
            pending.timer.start()
            return datetime.now(UTC) + self.lifetime

    def claim(self, run_id: UUID, user_id: int, subject_id: UUID | None = None) -> PendingRun[P]:
        with self._lock:
            self.remove_expired()
            pending = self._find(run_id, user_id)
            if subject_id not in (None, pending.subject_id):
                raise NotFoundError(self.messages.not_found)
            if pending.busy:
                raise ConflictError(self.messages.already_answering)
            pending.busy = True
            return pending

    def release(self, pending: PendingRun[P]) -> None:
        with self._lock:
            self._refuse_abandoned(pending)
            pending.busy = False
            self.remove_expired()

    def finish(self, pending: PendingRun[P]) -> None:
        with self._lock:
            self._refuse_abandoned(pending)
            self.remove(pending)

    def discard(self, run_id: UUID, user_id: int) -> None:
        with self._lock:
            self.remove_expired()
            pending = self._find(run_id, user_id)
            if not pending.busy:
                self.remove(pending)
            elif not self._abandon(pending):
                raise ConflictError(self.messages.already_answering)

    def cancel_current(self, user_id: int) -> None:
        with self._lock:
            self.remove_expired()
            current = self._current(user_id)
            if current is None:
                return
            if current.busy:
                current.abandoned = True
            else:
                self.remove(current)

    def remove(self, pending: PendingRun[P]) -> None:
        with self._lock:
            self._runs.pop(pending.id, None)
            if pending.timer is not None:
                pending.timer.cancel()
            pending.payload = None
            pending.run.erase()

    def remove_expired(self) -> None:
        with self._lock:
            now = self.clock()
            for pending in list(self._runs.values()):
                if not pending.busy and pending.deadline <= now:
                    self.remove(pending)

    def clear(self) -> None:
        with self._lock:
            for pending in list(self._runs.values()):
                self.remove(pending)

    def _replace_waiting(self, user_id: int) -> None:
        previous = self._current(user_id)
        if previous is None:
            return
        if not previous.busy:
            self.remove(previous)
        elif not self._abandon(previous):
            raise ConflictError(self.messages.still_starting)

    def _current(self, user_id: int) -> PendingRun[P] | None:
        return next(
            (pending for pending in self._runs.values() if pending.user_id == user_id and not pending.abandoned), None
        )

    def _abandoned_by(self, user_id: int) -> int:
        return sum(run.abandoned for run in self._runs.values() if run.user_id == user_id)

    def _find(self, run_id: UUID, user_id: int) -> PendingRun[P]:
        pending = self._runs.get(run_id)
        if pending is None or pending.user_id != user_id or pending.abandoned:
            raise NotFoundError(self.messages.not_found)
        return pending

    def _abandon(self, pending: PendingRun[P]) -> bool:
        if self._abandoned_by(pending.user_id) >= self.max_abandoned_per_user:
            return False
        pending.abandoned = True
        return True

    def _refuse_abandoned(self, pending: PendingRun[P]) -> None:
        if pending.abandoned:
            self.remove(pending)
            raise ConflictError(self.messages.abandoned)
