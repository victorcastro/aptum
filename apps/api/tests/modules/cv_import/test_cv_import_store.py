from datetime import timedelta
from uuid import uuid4

import pytest
from support.clock import Clock

from aptum_api.ai.pending import PendingStore
from aptum_api.ai.runtime import PausableRun
from aptum_api.core.exceptions import ConflictError, NotFoundError
from aptum_api.modules.cv_import.graph import import_graph
from aptum_api.modules.cv_import.store import IMPORT_MESSAGES


@pytest.fixture
def store():
    clock = Clock()
    store = PendingStore(IMPORT_MESSAGES, max_runs=2, clock=clock)
    store.advance = lambda seconds: setattr(clock, "now", clock.now + seconds)
    yield store
    store.clear()


def add(store, user_id):
    pending = store.open(user_id, uuid4(), PausableRun(import_graph()))
    store.wait_for_user(pending, [])
    return pending


def test_one_import_per_user_and_a_maximum(store):
    first = add(store, 1)
    second = add(store, 1)
    assert len(store) == 1
    with pytest.raises(NotFoundError):
        store.claim(first.id, 1)
    store.claim(second.id, 1)
    with pytest.raises(ConflictError, match="still being read"):
        add(store, 1)
    add(store, 2)
    with pytest.raises(ConflictError, match="Too many"):
        add(store, 3)


def test_imports_expire_but_not_while_they_are_saved(store):
    waiting, saving = add(store, 1), add(store, 2)
    store.claim(saving.id, 2)
    store.advance(30 * 60)
    with pytest.raises(NotFoundError):
        store.claim(waiting.id, 1)
    assert len(store) == 1
    store.release(saving)
    assert len(store) == 0 and not saving.run._saver.storage


def test_a_timer_erases_expired_imports_without_requests():
    store = PendingStore(IMPORT_MESSAGES, lifetime=timedelta(milliseconds=20))
    pending = add(store, 1)
    pending.timer.join(2)
    assert len(store) == 0


def test_only_the_owner_reaches_an_import(store):
    pending = add(store, 1)
    for user_id, cv_id in ((2, pending.subject_id), (1, uuid4())):
        with pytest.raises(NotFoundError):
            store.claim(pending.id, user_id, cv_id)
    assert store.claim(pending.id, 1, pending.subject_id) is pending
