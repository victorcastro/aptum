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
- The API calls the AI providers to list the models of a user's key, to test it, to import a CV, to improve a text and to review a CV.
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
| `cv_import` | Reads a PDF or Word file with AI and proposes the content of an empty CV |
| `text_improvement` | Proposes a better version of a text of the CV with AI; it saves nothing |
| `cv_review` | Scores a CV with fixed rules and, on request, compares it with its target role with AI; it saves nothing |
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
- `cvs` never imports `cv_export`, `cv_import`, `cv_review`, `text_improvement`, `backup`, `setup`, `ai_settings` or `ai`. Writing a CV by hand never depends on AI.
- `cv_export` never imports `backup`, `setup`, `ai_settings`, `cv_import`, `cv_review` or `text_improvement`.
- `cv_import` never imports `backup`, `setup`, `cv_review` or `text_improvement`, and nothing in `ai`, `cvs` or `cv_export` imports it.
- `text_improvement` never imports `backup`, `setup`, `cv_import`, `cv_export` or `cv_review`.
- `cv_review` never imports `backup`, `setup`, `cv_import` or `text_improvement`.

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

The AI flows add one more: an import waits for the review, and an improved text for the answers, in the memory of the process that created them, for 30 minutes at most. A restart loses it.

## AI flows

The flows are written with [LangGraph](decisions/0004-langgraph-for-ai-flows.md), in the API, with the key of each user. A flow gets the key from `ai_settings` and calls the provider through `ai`. Only the import saves, through `cvs`, which knows nothing about AI.

### Import a CV

It fills an empty CV from a PDF or Word file.

```mermaid
flowchart LR
    read["Read the text"] --> extract
    subgraph graph["LangGraph"]
        extract["extract<br>AI provider"] --> validate["validate"]
        validate -->|"several problems, one retry"| extract
        validate --> prepare["prepare<br>items and questions"]
        prepare --> review["review<br>waits for the user"]
        review --> build["build"]
    end
    build --> save["Save the CV"]
```

- Only `extract` uses AI. The other steps are plain code.
- `validate` compares names, contact details, years, numbers and texts with the file. What is not there, such as an invented company, is left out with a notice. It cannot check what the model interprets: the country, the months, the equivalent degree and the languages with their level. That is one more reason why the user reviews everything.
- `prepare` turns the details that the database needs and the file lacks into questions.
- The steps know nothing about HTTP or the database: `service.py` checks who asks, runs the graph and saves.

### Improve a text

It proposes a new version of the summary, the description of a job, its responsibilities or the description of a project.

```mermaid
flowchart LR
    analyze["analyze<br>AI provider"] -->|"figures are missing"| ask["ask<br>waits for the user"]
    analyze -->|"nothing to ask"| write
    ask --> write["write<br>AI provider"]
    write --> evaluate["evaluate<br>code, then AI provider"]
    evaluate -->|"problems, one retry"| write
    evaluate --> proposal["Proposal"]
```

- The API saves nothing. The web puts the accepted text in the form, and the user saves it with the rest.
- `evaluate` checks the figures, the length and the format with plain code. Only a text that passes goes to the AI provider, which looks for unclear parts and for claims the user never made.
- A text is not delivered when the code finds a figure that is not in what the user wrote. It reads digits and common quantities in words, in Spanish and English, but not all of them, such as "a fifth" or "a decade". It compares values and units, not what each figure refers to: "3 years" also supports "3 projects". That is why the user reviews the text.
- Starting another text, or discarding one, cancels the one in progress: no more requests go to the provider after the current one.
- There are two versions of the text at most, so five requests to the provider, and 240 seconds for each request of the web. If the provider fails after the user answers, the answers can be sent again without a new analysis.
- The target role of the CV guides the words of the text. It is private and no export includes it.

### Review a CV

It has two parts. The score comes from fixed rules and needs no AI. The review with AI compares the CV with its target role.

```mermaid
flowchart LR
    rules["rules<br>score and findings"] --> requirements["requirements<br>AI provider"]
    requirements -->|"Send"| sections["one step for each section, two at a time<br>AI provider"]
    sections --> check["check"]
    check --> prioritize["prioritize<br>AI provider"]
    prioritize --> report["Report"]
```

- **The AI never changes the score.** `rules` is plain code and no answer of the AI enters it, so instructions hidden in the CV do not work. They only count as any other text, and the score measures how complete the CV is, not whether it is true.
- `requirements` lists what the target role usually asks for, not what a job offer asks for. The API keeps the list in memory for 24 hours, so a second review compares with the same one.
- `check` leaves out what quotes a text that is not in the CV, entries that do not exist and figures that the person did not write. The code, not the AI, decides the fit from the requirements that the CV shows. What the AI interprets can still be wrong.
- If one section fails, the report includes the others and says it.
- There are six requests to the provider at most and 240 seconds in all. The fields with the name and the contact details of the user are not sent, and the API tries to hide them inside the texts.
- Nothing is saved. The web keeps the report until the page is reloaded.
