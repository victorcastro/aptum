from typing import Protocol

from aptum_api.modules.cv.document import CVDocument


class CVTemplate(Protocol):
    def render(self, doc: CVDocument) -> bytes: ...
