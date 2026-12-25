from collections import OrderedDict, deque
from collections.abc import Callable
from math import ceil
from threading import Lock
from time import monotonic

from aptum_api.core.exceptions import TooManyAttemptsError


class AttemptLimiter:
    """At most `limit` attempts per key in a sliding window, kept in this process's memory. An
    attempt counts from the start, before it is checked, so parallel requests cannot exceed it."""

    def __init__(
        self, limit: int, window_seconds: int, *, max_keys: int = 10_000, clock: Callable[[], float] = monotonic
    ) -> None:
        self.limit = limit
        self.window = window_seconds
        self.max_keys = max_keys
        self.clock = clock
        self._attempts: OrderedDict[str, deque[float]] = OrderedDict()
        self._lock = Lock()

    def acquire(self, key: str) -> None:
        with self._lock:
            now = self.clock()
            attempts = self._attempts.setdefault(key, deque())
            while attempts and attempts[0] <= now - self.window:
                attempts.popleft()
            if len(attempts) >= self.limit:
                raise TooManyAttemptsError(max(1, ceil(attempts[0] + self.window - now)))
            attempts.append(now)
            self._attempts.move_to_end(key)
            while len(self._attempts) > self.max_keys:
                self._attempts.popitem(last=False)

    def release(self, key: str) -> None:
        """Take back the latest attempt: it was a valid one."""
        with self._lock:
            attempts = self._attempts.get(key)
            if attempts:
                attempts.pop()

    def clear(self, key: str | None = None) -> None:
        with self._lock:
            if key is None:
                self._attempts.clear()
            else:
                self._attempts.pop(key, None)
