from aptum_api.ai.pending import PendingMessages, PendingStore
from aptum_api.modules.text_improvement.checks import Question

IMPROVEMENT_MESSAGES = PendingMessages(
    too_many="Too many people are improving a text now; try again in a few minutes",
    not_found="Text improvement not found; it may have expired",
    already_answering="This text is already being written; wait a moment",
    still_starting="Your previous text is still being written; try again in a few minutes",
    abandoned="This text was cancelled",
)
MAX_ABANDONED_PER_USER = 3

improvements: PendingStore[list[Question]] = PendingStore(
    IMPROVEMENT_MESSAGES, max_abandoned_per_user=MAX_ABANDONED_PER_USER
)
