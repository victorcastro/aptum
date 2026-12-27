"""A clock that moves only when a test changes `now`."""


class Clock:
    now = 0.0

    def __call__(self) -> float:
        return self.now
