# Decisions

The architecture decisions of Aptum, and their reasons. Each one is short: context, decision and consequences.

| | Decision | Status |
| --- | --- | --- |
| [0001](0001-modular-monolith.md) | Modular monolith organised by feature | Accepted |
| [0002](0002-user-ai-keys.md) | Each user brings their own AI key, encrypted outside the database | Accepted |
| [0003](0003-ports-and-adapters-for-ai.md) | Ports and adapters only for AI | Accepted |
| [0004](0004-langgraph-for-ai-flows.md) | LangGraph for the AI flows | Accepted, not implemented yet |
| [0005](0005-cv-as-the-single-term.md) | "CV" as the single term, and backup format 1 | Accepted |

To record a new one, copy the structure of any of them and use the next number. Do not rewrite an accepted decision: add another that replaces it, and change the status of the first to `Replaced by <number>`.
