# 0003. Ports and adapters only for AI

- **Status:** accepted
- **Date:** 2026-12-26

## Context

With ports and adapters, the code depends on an interface (the port) and each external system has its own implementation (the adapter). It helps when there are several implementations, and it costs an extra layer in every place that uses it.

Aptum supports four AI providers, each with its own API, and they change often. For the rest there is one option: Postgres is the only database and FastAPI the only web framework.

## Decision

- The differences between AI providers stay in `aptum_api/ai`. The rest of the API asks for what it needs and does not know the addresses, formats or errors of a provider.
- `ai` imports nothing from `modules` and knows nothing about CVs. CI checks the imports.
- The other modules use the plain layers, router, service and repository, with SQLAlchemy directly. They have no interfaces with a single implementation.

## Consequences

- Adding or fixing a provider changes `ai`, and no CV code.
- The AI code can be tested without a network or a real key.
- Changing the database or the web framework would be a large change. That is accepted, because it is not planned.
- `ai` starts small. In 0.7.0 one class, `ProviderClient`, lists the models and tests a key for the four providers. The separate interface and adapters come with the first AI flow, not before.
