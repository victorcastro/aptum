from uuid import uuid4

import pytest

from aptum_api.ai.pending import PendingMessages, PendingStore, RunAbandonedError
from aptum_api.core.exceptions import ConflictError, NotFoundError

MESSAGES = PendingMessages(
    too_many="too many", not_found="not found", already_answering="busy", still_starting="starting", abandoned="gone"
)


class Run:
    erased = False

    def erase(self):
        self.erased = True


def store(**options):
    return PendingStore(MESSAGES, **{"max_active": 3, "max_abandoned_per_user": 2, **options})


def test_an_abandoned_run_counts_until_it_ends_and_never_comes_back():
    runs = store()
    first = runs.open(1, uuid4(), Run())
    second = runs.open(1, uuid4(), Run())
    assert first.abandoned and not second.abandoned and not first.run.erased
    with pytest.raises(RunAbandonedError):
        first.check_not_abandoned()
    second.check_not_abandoned()
    runs.open(2, uuid4(), Run())
    with pytest.raises(ConflictError, match="too many"):
        runs.open(3, uuid4(), Run())
    with pytest.raises(ConflictError, match="gone"):
        runs.wait_for_user(first, [])
    assert len(runs) == 2 and first.run.erased
    runs.open(3, uuid4(), Run())


@pytest.mark.parametrize("action", ["release", "finish"])
def test_ending_an_abandoned_run_removes_it(action):
    runs = store()
    pending = runs.open(1, uuid4(), Run())
    runs.wait_for_user(pending, [])
    runs.claim(pending.id, 1)
    with pytest.raises(NotFoundError):
        runs.discard(pending.id, 2)
    runs.discard(pending.id, 1)
    with pytest.raises(NotFoundError):
        runs.claim(pending.id, 1)
    with pytest.raises(ConflictError, match="gone"):
        getattr(runs, action)(pending)
    assert len(runs) == 0 and pending.run.erased


def test_one_user_cannot_fill_the_store_with_abandoned_runs():
    runs = store(max_active=10)
    for _ in range(3):
        runs.open(1, uuid4(), Run())
    with pytest.raises(ConflictError, match="starting"):
        runs.open(1, uuid4(), Run())
    assert len(runs) == 3


def test_a_store_does_not_abandon_unless_it_is_asked_to():
    runs = store(max_abandoned_per_user=0)
    pending = runs.open(1, uuid4(), Run())
    with pytest.raises(ConflictError, match="starting"):
        runs.open(1, uuid4(), Run())
    with pytest.raises(ConflictError, match="busy"):
        runs.discard(pending.id, 1)
    assert not pending.abandoned


def test_the_current_run_of_a_user_can_be_cancelled_without_its_id():
    runs = store(max_active=10)
    runs.cancel_current(1)
    waiting = runs.open(1, uuid4(), Run())
    runs.wait_for_user(waiting, [])
    other = runs.open(2, uuid4(), Run())
    runs.cancel_current(1)
    assert waiting.run.erased and len(runs) == 1 and not other.abandoned
    busy = [runs.open(1, uuid4(), Run()) for _ in range(3)]
    runs.cancel_current(1)
    assert all(pending.abandoned for pending in busy) and not other.abandoned
    with pytest.raises(ConflictError, match="starting"):
        runs.open(1, uuid4(), Run())
    runs.remove(busy[0])
    runs.open(1, uuid4(), Run())
