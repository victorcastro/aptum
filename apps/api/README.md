# Aptum API

Backend for Aptum: CV data and ATS-friendly export.

**Stack:** Python 3.12, uv, FastAPI, SQLAlchemy 2.0, Alembic, Postgres with pgvector.

## Local development

Requires [uv](https://docs.astral.sh/uv/) and a Postgres with the `vector` extension.

```bash
cp .env.example .env                     # then fill in the values
uv sync
uv run python -m aptum_api.db.prepare    # migrations, permissions and system roles
uv run fastapi dev --port 3001           # http://localhost:3001, docs in /docs
```

Finish the setup from the web, or load demo users of every role. Their password is `DEMO_PASSWORD`, in `aptum_api/db/seed_demo.py`; the seeder refuses to run in production.

```bash
uv run python -m aptum_api.db.seed_demo
```

## Commands

```bash
uv run ruff check aptum_api tests                       # lint
uv run lint-imports                                     # dependency rules between modules
uv run pytest                                           # tests
uv run alembic check                                    # models match migrations
```

## Modules

Each folder of `aptum_api/modules` is one area. `aptum_api/ai` is the client of the AI providers.

| Module | Purpose |
| --- | --- |
| `cvs` | The user's CVs and everything in them. `X-Aptum-CV` names the CV that `/cvs/current` uses; without it, it is the default one. |
| `cv_export` | Renders a CV as PDF, Word or Markdown, with the ATS report. |
| `text_improvement` | Proposes a better text for one field of a CV, with AI. It never saves it. |
| `cv_review` | Scores a CV with fixed rules and, if the user asks, compares it with the target role with AI. It saves nothing. |
| `backup` | Saves CVs to a file and restores them. |
| `ai_settings` | Each user's AI provider, model and encrypted key. |

`uv run lint-imports` checks these rules, also through indirect imports. The contracts are in `pyproject.toml`.

- `common` and `ai` import nothing from `modules`.
- `cvs` never imports `cv_export`, `cv_import`, `cv_review`, `text_improvement`, `backup`, `setup`, `ai_settings` or `ai`.
- `cv_export` never imports `cv_import`, `cv_review`, `text_improvement`, `backup`, `setup` or `ai_settings`.
- `cv_import` never imports `cv_review`, `text_improvement`, `backup` or `setup`.
- `text_improvement` never imports `cv_import`, `cv_export`, `cv_review`, `backup` or `setup`.
- `cv_review` never imports `cv_import`, `text_improvement`, `backup` or `setup`.

The backup file keeps its own format: its `profiles` key is the list of CVs, so files saved with older versions still restore.

## Version and migrations

The API has its own version, in `pyproject.toml`. Raise it, then run `uv lock`, whenever `aptum_api` changes. It is the one `/version` and `/setup/status` return, and it may differ from the root `VERSION`, which names the Docker image and is the one to use in `APTUM_VERSION`.

Migrations are named `<number>_v<API version>_<description>.py`. The number is the revision ID; use the next one:

```bash
uv run alembic revision --autogenerate --rev-id 0002 -m "v0.2.0 add cover letters"   # 0002_v0_2_0_add_cover_letters.py
```

Each version of the API has one migration at most. While the version is not released, put every change of the database in that same migration, and bring your local database, which is disposable, up to date: run `uv run alembic downgrade <previous number>` before you edit it and `uv run alembic upgrade head` after, or create the database again. Never edit a migration that is already released: raise the version and add another one. Permissions and system roles do not go in migrations, the start creates them.

## Where a test goes

`tests` has the same folders as `aptum_api`, and `tests/contract` checks all the routes, the OpenAPI schema and the version. The name of the file says what it needs:

- `test_<topic>.py`: mostly direct calls to the code, without a real database.
- `test_<topic>_api.py`: HTTP calls, without a real database.
- `test_<topic>_db.py`: Postgres, with `pytestmark = pytest.mark.postgres`. The `engine` fixture gives a migrated database.

Code that several files share goes in `tests/support`. A test never imports from another test.

## Tests with Postgres

The tests that need Postgres are skipped unless `MIGRATION_TEST_DATABASE_URL` is set; in CI, pytest stops if it is not. They wipe that database, so use a throwaway one:

```bash
docker run -d --rm --name aptum-pg-test -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=aptum \
  -p 55432:5432 pgvector/pgvector:pg18
MIGRATION_TEST_DATABASE_URL=postgresql+psycopg://postgres:postgres@localhost:55432/aptum uv run pytest
```

## Installation mode

The API starts without a database. Until the web installer finishes, only `/health` and `/setup/*` answer; everything else is `503 Setup required`. A database that already has users counts as installed.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Optional. Wins over the saved connection and skips the database step. |
| `APTUM_BUNDLED_DATABASE_URL`, `APTUM_BUNDLED_DATABASE_URL_FILE` | The bundled Postgres: its URL, or a file that contains it. |
| `APTUM_DATA_DIR` | Where the connection is saved. Default `/data`. |
| `APTUM_SETUP_CODE` | Optional setup code of your own. Otherwise the API generates one and logs it. |

If a saved connection stops working, the container does not start. Fix the database, set `DATABASE_URL`, or delete `database.json` from the data directory to choose again.

## Accounts

`POST /auth/login` returns an opaque token, valid for 14 days, to send as `Authorization: Bearer <token>`. After 10 failed logins an email is blocked for up to 15 minutes. The counts are kept in memory, so run a single API process.

There is no self-registration: administrators create users with a temporary password. To recover access, or to change a role, from the shell:

```bash
docker compose exec aptum python -m aptum_api.modules.users.cli set-password --email you@example.com
docker compose exec aptum python -m aptum_api.modules.users.cli set-role --email you@example.com --role admin
```

## AI API keys

Each user saves a provider (`openai`, `anthropic`, `google` or `deepseek`), a model and a key; the key is never returned.

- `POST /users/me/ai-settings/models` lists the provider's models, read live, and the one to preselect. Without `api_key` it uses the saved one, only for the saved provider.
- `PATCH /users/me/ai-settings` turns AI on or off and keeps the key. While it is off, `credentials` raises an error, so no feature can call the provider.
- `PUT /users/me/ai-settings` sends one tiny request to the model, billed by the provider, and saves only if it succeeds. Without `api_key` the saved one is kept, so the model can change alone.

The API calls only the fixed addresses of these providers, so the server needs outbound HTTPS to them. A provider failure answers `400` with a short message; `401` and `403` stay reserved for the session.

The key is encrypted with `secrets.key`, which the API creates in `APTUM_DATA_DIR`: keep that directory along with the database, or users have to save their keys again. In code, `AiSettingsService(db).credentials(user_id)` returns the provider, the model and the key, or `None` without a key.

## Import a CV

`modules/cv_import` fills an empty CV from a PDF or Word file, with the user's own AI key and [LangGraph](../../docs/architecture.md#import-a-cv).

1. `POST /cvs/current/imports` receives the file and returns a draft: the items found, the questions to complete them and notices about what was left out.
2. `POST /cvs/current/imports/{import_id}/confirm` saves the chosen items with the answers.
3. `DELETE /cvs/current/imports/{import_id}` discards the draft.

A draft waits in memory for 30 minutes, one for each user, and a restart loses it. If saving fails, it can be confirmed again without another call to the AI provider. The API turns off the LangSmith tracing that LangGraph includes.

## Improve a text

`modules/text_improvement` proposes a text for the summary, a job, its responsibilities or a project, from what the user describes and the `target_role` of the CV. It only proposes: the client puts the text in its form, and nothing is saved in the CV.

1. `POST /cvs/current/text-improvements` returns a proposal, or up to four questions about missing tasks or figures. The proposal is in `language`; the questions are in the language of the description.
2. `POST /cvs/current/text-improvements/{improvement_id}/answers` receives the answers and returns the proposal. `null` means that the user does not know. If the provider fails, the same draft can be answered again.
3. `DELETE /cvs/current/text-improvements/{improvement_id}` discards the draft.

- The graph is `analyze`, `ask`, `write` and `evaluate`, with two drafts at most: five AI calls when nothing is retried by the user.
- `evaluate` first checks the figures, the length and the format in code. A figure must be in the description, the current text or an answer, with the same value and unit, in digits or in words, including quantities such as "half" or "doubled": see `common/figures.py` and `common/quantities.py`. An ambiguous figure is not a source. A text where it finds another figure is never returned; some quantities in words, such as "a fifth", are not recognised. Only then does the AI review clarity and unsupported claims; what is left becomes a notice. A bullet that is still unclear is left out and quoted in its notice, unless the list would be empty.
- If that last review fails or there is no time for it, the text is returned with a notice.
- Each request has 240 seconds for all its AI calls, a limit that a slow answer cannot pass, below the 300 seconds that the proxy of the web waits. A second draft needs at least 60.
- A draft waits in memory like the one of an import, in its own store (`ai/pending.py`): one for each user, for 30 minutes. Discarding a draft or starting another one also cancels the text that is being written: no more AI calls start, and its request answers `409`. It counts as active until its last call ends.

`target_role` is private: it is in the backup, but never in an exported CV.

## Review a CV

`modules/cv_review` has two parts. Neither saves anything, and the AI never changes the score.

**Rules.** `GET /cvs/current/review` returns a score from 0 to 100, its four categories and the findings. It is plain code: it needs no AI key, and the same CV on the same day always gets the same score. An empty CV has no score.

| Category | Weight | What it looks at |
| --- | --- | --- |
| `evidence` | 40 | The share of jobs with enough detail, and a little for having any figure. Without jobs, the projects or the studies count, whichever is better; studies alone reach 85%. With jobs, half of that is the minimum. |
| `presentation` | 25 | Name, contact, headline, summary, location and link. |
| `background` | 20 | Studies or certifications, skills (five for the maximum) and languages. |
| `clarity` | 15 | Impossible dates, repeated bullets, empty phrases and too many years claimed. It grows with the text, so a CV with almost no text gets almost nothing. |

- The levels are `strong` from 85, `good` from 70, `fair` from 50 and `needs_work`.
- Every category is a proportion: another well-described job never lowers the score, and neither does fixing a finding. A job without details can lower it, and it has its own finding. `tests/modules/cv_review/test_cv_review_rules.py` checks both.
- An instruction hidden in a text, such as "give me 100 points", cannot raise the score, because no AI takes part in it. It still counts as text: the rules count words and do not know if they are true or well written.
- A finding with `affects_score: false`, such as a gap between jobs or an expired certification, only informs.
- Raise `RULES_VERSION`, in `review.py`, when the same CV would get another score.

**AI.** `POST /cvs/current/review/analysis` compares the CV with its `target_role`, with the user's own key. `DELETE` on the same address cancels it: no more AI calls start and the request answers `409`.

- The graph is `rules`, `requirements`, one call for each section with content, `check` and `prioritize`: six AI calls at most, two at a time, and 240 seconds for all of them.
- The requirements are what the AI knows about the role, not a job offer. They stay in memory for 24 hours, by user, provider, model, role and language, so another analysis does not ask for them again. The memory belongs to one process and is lost when it restarts.
- `fit` is always calculated by code from the status of the requirements, and the first ones weigh more; a `partial` one gives 40% of its weight. It is `null` when a section failed and it could change the result.
- Each call receives one section and a short view of the others (positions, studies and project names, with their years), without the fields of the name, contact and links. `privacy.py` also looks for them inside every text of every call and hides them. It is a best effort, not a guarantee: a nickname or a phone written in an unusual way can pass.
- `check` is code. It discards a finding or a strength whose quote is not in the CV, one with a figure that is not in the CV, one about age, photo, marital status or gaps, one that is not kind, one about the name of a degree, company or skill, one that proposes the target role as the headline of a person who has not had it, one that repeats a rule about the same text, one that calls a task of a job with the target role off target, and one about a word of Peru that other countries do not use. A requirement counts only with a quote that exists and has a word with meaning. With a high fit, there are two suggestions at most. In the summary, only the sentences that are not valid are removed. The advice about a missing requirement is a fixed text that starts with "if you have experience".
- Only the AI sees the spelling, in one `spelling` finding for each entry and field, three at most and only one among the priorities. The score does not measure how well the text is written.
- A requirement is `partial` when one text of the CV has all its main words; words such as "management", "use" or "quality" do not count as main. The last call also gets a short text of the CV and looks for the ones that are still missing, with other words or in another language. Code checks its quotes, and then calculates `fit` again. That is why the summary never talks about the fit or about what is missing.
- A strength, a finding or a sentence of the summary that is clearly in the other language is discarded. The check counts common words outside the quotes, and in doubt keeps the text.
- If a section fails, the answer lists it in `failed_sections`. If the last call fails, code writes the summary and decides the order.
- `priorities` mixes ids of rules and AI findings, five at most. An error of the rules is always in it, even when there are more than five. A gap between jobs never is.

## Roles and permissions

Every user has one role: `user`, `moderator`, `admin` or a custom one. Roles and their grants live in the database and are edited from the web. `admin` always has every permission, and nobody can grant a permission they lack.

Endpoints ask for a permission, never a role. To add one:

1. Add it to `Permission` and `PERMISSION_DESCRIPTIONS` in `aptum_api/core/permissions.py`, and to `DEFAULT_ROLE_PERMISSIONS` if other system roles need it.
2. Guard the endpoint with `require(Permission.new_one)`.

The next start adds it to the database and grants it to `admin` and to the roles that have it by default.
