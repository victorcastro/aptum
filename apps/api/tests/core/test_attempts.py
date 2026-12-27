import pytest

from aptum_api.core.attempts import AttemptLimiter
from aptum_api.core.exceptions import TooManyAttemptsError


def test_the_limiter_window_slides_and_forgets_the_oldest_keys():
    now = [0.0]
    limiter = AttemptLimiter(2, 60, max_keys=2, clock=lambda: now[0])
    limiter.acquire("a")
    now[0] = 30
    limiter.acquire("a")
    with pytest.raises(TooManyAttemptsError) as blocked:
        limiter.acquire("a")
    assert blocked.value.headers == {"Retry-After": "30"}
    now[0] = 60
    limiter.acquire("a")
    limiter.acquire("b")
    limiter.acquire("c")
    assert len(limiter._attempts) == 2
