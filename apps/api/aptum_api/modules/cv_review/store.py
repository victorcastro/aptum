from collections import OrderedDict
from collections.abc import Callable, Hashable
from threading import Lock
from time import monotonic

from aptum_api.ai.pending import PendingMessages, PendingStore

MAX_ACTIVE_ANALYSES = 5
MAX_ABANDONED_PER_USER = 2
MAX_REMEMBERED_ROLES = 500
REMEMBERED_SECONDS = 24 * 60 * 60.0


class RequirementsMemory:
    def __init__(
        self,
        *,
        max_roles: int = MAX_REMEMBERED_ROLES,
        seconds: float = REMEMBERED_SECONDS,
        clock: Callable[[], float] = monotonic,
    ) -> None:
        self.max_roles = max_roles
        self.seconds = seconds
        self.clock = clock
        self._roles: OrderedDict[Hashable, tuple[float, tuple[str, ...]]] = OrderedDict()
        self._lock = Lock()

    def get(self, key: Hashable) -> tuple[str, ...] | None:
        with self._lock:
            self._forget_expired()
            found = self._roles.get(key)
            return found[1] if found else None

    def put(self, key: Hashable, requirements: tuple[str, ...]) -> None:
        with self._lock:
            self._forget_expired()
            self._roles.pop(key, None)
            self._roles[key] = self.clock() + self.seconds, requirements
            while len(self._roles) > self.max_roles:
                self._roles.popitem(last=False)

    def clear(self) -> None:
        with self._lock:
            self._roles.clear()

    def _forget_expired(self) -> None:
        now = self.clock()
        for key in [key for key, (deadline, _) in self._roles.items() if deadline <= now]:
            del self._roles[key]


role_requirements = RequirementsMemory()

analyses: PendingStore[None] = PendingStore(
    PendingMessages(
        too_many="Too many people are reviewing a CV now; try again in a few minutes",
        not_found="Analysis not found",
        already_answering="Your CV is already being reviewed; wait a moment",
        still_starting="Your previous analysis is still ending; try again in a few minutes",
        abandoned="This analysis was cancelled",
    ),
    max_active=MAX_ACTIVE_ANALYSES,
    max_abandoned_per_user=MAX_ABANDONED_PER_USER,
)
