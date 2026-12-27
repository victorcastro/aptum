# 0004. LangGraph for the AI flows

- **Status:** accepted. The import of a CV uses it since Aptum 0.8.0, the improvement of texts since 0.9.0 and the review of a CV since 0.10.0.
- **Date:** 2026-12-26

## Context

Three AI flows are planned: import a CV, improve texts and review a CV. They have several steps, and the import has to stop in the middle: nothing an AI model reads from a file should be saved before the user reviews it. Writing by hand the pause, the resume and the state of each step is possible, but it is code that a library already has.

The state of a flow holds the content of a CV, which is personal data, and the flow needs the API key of the user, which is a secret.

## Decision

- The AI flows are written as [LangGraph](https://docs.langchain.com/oss/python/langgraph/overview) graphs in the API.
- The import pauses for the user's review and saves only what the user accepts.
- The checkpoint, which keeps a paused flow, stays in memory. It is not written to the database or to disk.
- The API key never enters the state of the graph, because the state is what the checkpoint keeps. Each run gets the key apart.
- Tracing to LangSmith is off. Aptum turns it off in the code, so an environment variable cannot turn it on by accident.
- There are no LangChain provider adapters. The steps call the providers through `aptum_api/ai` ([0003](0003-ports-and-adapters-for-ai.md)).

## Consequences

- A restart loses the imports that wait for a review, and the user starts them again. No unfinished CV content stays in the installation.
- The user's review must reach the process that started the import, so this is one more reason to run a [single API process](../architecture.md#limits-and-scaling). Paused imports also need a time limit, or they would fill the memory.
- LangGraph brings `langchain-core` and the LangSmith client as its own dependencies, even though Aptum does not use them directly. That is why tracing needs an explicit rule and a test.
- Aptum maintains its own code for each provider.
