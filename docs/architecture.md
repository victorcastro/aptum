# Architecture

Aptum is a modular monolith: one repository, one Docker image and one database, with the code organised by feature. The reasons are in the [decisions](decisions/README.md).

## Runtime

```mermaid
flowchart LR
    browser["Browser"]
    subgraph container["Container: victorcastro/aptum"]
        web["Web: Next.js, port 3000<br>pages and API proxy"]
        api["API: FastAPI, 127.0.0.1:3001"]
        data[("/data<br>secrets and connection")]
    end
    postgres[("Postgres with pgvector")]
    hub["Docker Hub"]
    ai["AI providers: OpenAI, Anthropic,<br>Google, DeepSeek"]

    browser -->|"HTTP, or HTTPS through your proxy"| web
    web -->|"token of the session"| api
    api --> postgres
    api --> data
    api -->|"key of each user"| ai
    web -->|"looks for new versions"| hub
```

- One container runs two processes, started by [`docker/start.sh`](../docker/start.sh). If one stops, the container stops.
- Only the web has a published port. The browser never calls the API: it calls `/api/proxy/*`, and the web adds the session token, which it keeps in an httpOnly cookie. Sign-in and the installer have their own routes, `/api/auth/session` and `/api/setup/*`.
- Before the API starts, the container runs the pending migrations and brings the permissions and system roles up to date.
- The database is the one in `compose.yml` or in the Dokploy template, or an external one.
- The API calls the AI providers only to list the models of a user's key and to test it. No AI feature uses the key yet.
- `UPDATE_CHECK=false` turns off the call to Docker Hub.

## A request in the API

```mermaid
flowchart LR
    request["Request"] --> router["router.py<br>HTTP, session, permission"]
    router --> service["service.py<br>rules and transaction"]
    service --> policy["policy.py<br>who may do what"]
    service --> repository["repository.py<br>queries"]
    repository --> database[("Postgres")]
    router -.- schemas["schemas.py<br>input and output"]
    repository -.- models["models.py<br>tables"]
```

- **Router:** reads the request, asks for a session or a permission and calls the service. It never asks for a role by name.
- **Service:** applies the rules, records the audited changes and decides when to commit.
- **Policy:** rules that depend on the data, as functions that do not touch the database. Only some modules need one.
- **Repository:** the queries of the module. It never commits. A few tasks that write a whole CV or prepare the installation query the database directly.

A few read-only endpoints of the catalogs go from the router to the repository, because there is no rule to apply.

Errors are exceptions of `core/exceptions.py`; each one has its HTTP status.

`/cvs/current` is the CV that the `X-Aptum-CV` header names, or the default one. The service always checks that it belongs to the user.

## Folders

```text
apps/api/aptum_api/
  main.py          the application and its routers
  openapi.py       writes the API contract that the web client is generated from
  common/          types, constants and helpers with no knowledge of any module
  core/            configuration, session, permissions, encryption, errors
  db/              connection, migrations, demo data
  ai/              calls to the AI providers; knows nothing about CVs
  modules/         one folder for each feature
apps/web/src/
  app/             pages and route handlers
  features/        components, hooks, schemas and lib of each feature
  components/      shared components
  lib/             shared code, the generated API client and server-only code
docker/            start and health check of the container
dokploy/           Dokploy template
scripts/           development environment
```

The modules of the API:

| Module | Contents |
| --- | --- |
| `cvs` | The CVs of each user and everything written in them |
| `cv_export` | PDF, Word and Markdown, the templates and the ATS checks |
| `backup` | The backup file: download and restore |
| `companies`, `skills`, `skill_categories`, `commons` | Catalogs: companies and industries, skills and their categories, degrees and languages |
| `users`, `auth`, `roles` | Accounts, sessions, roles and permissions |
| `ai_settings` | The AI provider, model and key of each user |
| `setup` | The web installer |
| `audit`, `system` | The log of changes and the information about the installation |

In the web, the main features about CVs are `cvs` (the list and the current CV), `cv-editor` (the page of a CV) and `cv-export` (the export page).

## Dependency rules

CI checks them and fails if one is broken: [import-linter](https://import-linter.readthedocs.io/) for the API and [dependency-cruiser](https://github.com/sverweij/dependency-cruiser) for the web. The exact lists are in `apps/api/pyproject.toml` and `apps/web/.dependency-cruiser.mjs`. To run them, use `uv run lint-imports` in `apps/api` and `npm run lint:boundaries` in `apps/web`.

In the API:

- `common` and `ai` import nothing from `modules`.
- `cvs` never imports `cv_export`, `backup`, `setup`, `ai_settings` or `ai`. Writing a CV by hand never depends on AI.
- `cv_export` never imports `backup`, `setup` or `ai_settings`.

In the web:

- The features are in layers, and one imports only from the layers before its own.
- No chain of imports leaves a feature and comes back to the same file.
- Only `src/app` imports from `src/app`.
- `src/lib` and `src/components/ui` never import a feature.

The rules do not make every module independent. The catalogs read the tables of `cvs` to know whether something is in use, and `core` imports `auth` and `users` to identify who makes a request. That is normal in a monolith with one database; the rules protect the boundaries that matter most.

## Add a module

In the API:

1. Create `modules/<name>/` with the files it needs: `router.py`, `schemas.py`, `service.py`, `repository.py`, `models.py`, `policy.py`.
2. Include the router in `main.py`.
3. If it has tables, import its models in `db/migrations/env.py` and create a [migration](../apps/api/README.md#version-and-migrations).
4. If it needs a permission, [add it](../apps/api/README.md#roles-and-permissions).
5. Add tests. If it must stay apart from other modules, add the rule to `[tool.importlinter]` in `pyproject.toml`.

In the web:

1. Run `npm run api:generate`.
2. Create `src/features/<name>/` with its `components`, `hooks`, `schemas` and `lib`, only the ones it needs.
3. Add it to a layer of `FEATURE_LAYERS`, in `.dependency-cruiser.mjs`.
4. Add the page in `src/app/`, which only puts the pieces of the feature together.

## Limits and scaling

Aptum is made for one person or a small group on one server. **It runs one API process and one web process. Do not run several copies of the container, or several API workers, against the same database.** These are the reasons:

| What | Where it lives | With several processes |
| --- | --- | --- |
| Failed sign-ins, password changes and setup codes | Memory, `core/attempts.py` | Each process counts apart, so the limit is multiplied. A restart also clears the counts. |
| `secrets.key` | Disk, `APTUM_DATA_DIR` | A process on another disk creates another key and cannot read the AI keys saved by the first. Two that start with an empty disk can also create it at the same time. |
| `database.json` and `setup-code` | Disk, `APTUM_DATA_DIR` | Each process would ask for its own installation, unless `DATABASE_URL` and `APTUM_SETUP_CODE` are set. |
| Limit of two password hashes at a time | Memory, `modules/auth/passwords.py` | It applies to each process, so the memory and processor used can grow. |
| Latest version in Docker Hub | Memory of the web, `lib/server/latest-version.ts` | Each process asks for itself. It does no harm. |

Some parts are already safe: the sessions and all the CVs are in Postgres, the exported files are created for each request and not stored, and Postgres locks make the migrations, the roles and the installation run one at a time.

To run several API processes, Aptum would have to:

1. Count the attempts in a shared place, such as Postgres.
2. Receive the encryption key from outside, or share it, and never create it in more than one place.
3. Take the database connection from `DATABASE_URL` in every process.
4. Separate the API from the web in different containers, or accept that they grow together.
5. Run the migrations as a step before the start, because earlier versions may not work with an updated database.

The planned import of a CV adds one more: its state would also be in memory (see below).

## Planned: AI flows

**None of these flows exists yet.** Today a user can save an AI key, and that is all. The web has a draft of the import screen that is turned off (`cvImport` in `src/config/features.ts`) and works with sample answers, not with AI.

| Flow | What it would do |
| --- | --- |
| Import a CV | Read a file, propose the content of a CV and wait for the user to review it before saving |
| Improve texts | Suggest a better version of a text the user wrote |
| Review a CV | Point out what to improve in a whole CV |

The plan is to write them with [LangGraph](decisions/0004-langgraph-for-ai-flows.md), in the API, with the key of each user. Each flow would get the key from `ai_settings`, call the provider through `ai` and save through `cvs`, which would still know nothing about AI.

```mermaid
flowchart LR
    subgraph planned["Planned: import a CV"]
        read["Read the file"] --> propose["Propose the content"]
        propose --> review{"The user reviews it"}
        review -->|"accepts"| save["Save the CV"]
        review -->|"rejects"| discard["Discard it"]
    end
```
