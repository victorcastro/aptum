from aptum_api.ai.pending import PendingMessages, PendingRun, PendingStore
from aptum_api.modules.cv_import.draft import Entry

IMPORT_MESSAGES = PendingMessages(
    too_many="Too many people are importing a CV now; try again in a few minutes",
    not_found="Import not found; it may have expired",
    already_answering="This import is already being saved; wait a moment",
    still_starting="Your previous file is still being read; try again in a couple of minutes",
)

type PendingImport = PendingRun[list[Entry]]

imports: PendingStore[list[Entry]] = PendingStore(IMPORT_MESSAGES)
