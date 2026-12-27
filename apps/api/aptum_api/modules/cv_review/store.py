from aptum_api.ai.pending import PendingMessages, PendingStore

MAX_ACTIVE_ANALYSES = 5
MAX_ABANDONED_PER_USER = 2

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
