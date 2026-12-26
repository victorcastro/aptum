# 0001. Modular monolith organised by feature

- **Status:** accepted
- **Date:** 2026-12-26

## Context

People install Aptum by themselves, on their computer or on a small server, often with no technical knowledge. Each extra service is one more thing to install, update and repair. The code still has to stay easy to understand as features are added.

## Decision

- One repository, one Docker image with the API and the web, and one Postgres database. Both apps are released together.
- Code is grouped by feature: `modules/<name>` in the API and `features/<name>` in the web. Inside an API module, the layers are router, service and repository.
- A few dependency rules between modules are checked in CI, with import-linter in the API and dependency-cruiser in the web.

## Consequences

- Installing and updating is one step, and one change can cross the API and the web in the same pull request.
- One transaction can cover several modules, and a module may read the tables of another. The modules are not independent services.
- The rules cover only the boundaries that are written down. A new boundary needs a new rule.
- The whole application grows together. Today it runs a single API process: see [Limits and scaling](../architecture.md#limits-and-scaling).
