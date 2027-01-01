# Contributing to Aptum

Thank you for your interest. For anything larger than a small fix, open an [issue](https://github.com/victorcastro/aptum/issues) first, so the idea is agreed before you write the code. Report security problems in private: see [SECURITY.md](SECURITY.md). The [Code of Conduct](CODE_OF_CONDUCT.md) applies here.

[docs/architecture.md](docs/architecture.md) explains how the code is organised, and [docs/decisions](docs/decisions/README.md) why.

## Set up

You need Docker, [uv](https://docs.astral.sh/uv/) and Node.js 22 or newer, on macOS or Linux. From the root:

```bash
./scripts/run-develop.sh
```

It starts a temporary database with demo users, the API on port 3001 and the web on port 3000. Sign in at `http://localhost:3000` as `admin@aptum.test` with the password `aptum-local-demo`. `Ctrl+C` stops everything and deletes the database.

To run each app separately, follow the README of [`apps/api`](apps/api/README.md) or [`apps/web`](apps/web/README.md).

## Branch and pull request

`main` is the only long-lived branch, and every pull request goes to it.

1. Fork the repository and clone your fork.
2. Create a branch called `version/<x.y.z>` from the latest `main` of this repository. `<x.y.z>` is the next public version, the one your change would publish. The branch lives in your fork, so it cannot clash with another one here.
3. Make the change, raise the versions and add the changelog entry (below).
4. Open the pull request against `main`. Leave **Allow edits by maintainers** on.

If another pull request is merged first and takes your version, update your branch with `main` and use the next number. You do not have to rename the branch: only the files and the title count. If you are not sure which number to use, ask in the issue.

Each pull request publishes a version when it is merged, so keep it to one purpose.

### Title

Pull requests are squash-merged, so the title becomes the commit on `main`:

```text
v<x.y.z>: <main change>
```

For example, `v0.3.0: Import CVs from PDF`.

- Use the version in `VERSION`, an imperative verb, about 50 characters at most and no final period.
- Name only the most important change. The rest goes in the changelog and the description.
- Do not use `Release` or prefixes such as `feat:`.

## Versions

There are three, and they do not have to match:

| Version | Where | When to raise it |
| --- | --- | --- |
| Public | `VERSION`, `dokploy/meta.json` and `APTUM_VERSION` in `dokploy/blueprints/aptum/template.toml`, all three equal | In every pull request |
| API | `apps/api/pyproject.toml`, then `uv lock` | Only when `apps/api/aptum_api` changes |
| Web | `apps/web/package.json`, then `npm install` | Only when `apps/web` changes |

The public version names the Docker image and the GitHub release. CI rejects a version that goes down, or that was not raised when it had to be.

## Dokploy catalog

There are two templates, and each one is updated in its own way:

- **The one in `dokploy`:** every release moves the `stable` tag, and the address in the README always installs the latest version.
- **The one in the [official catalog](https://github.com/Dokploy/templates):** the **Dokploy catalog** workflow tests the template and opens a draft pull request there. It runs after each release that ends in `.0`. For another version, run it by hand from `main`. Before you mark the draft as ready, install that version in a Dokploy and tick its box.

The workflow needs the secret `DOKPLOY_CATALOG_TOKEN`, a classic token with only `public_repo`. Without it, the workflow tests the template and opens nothing.

## Changelog

The root [`CHANGELOG.md`](CHANGELOG.md) is the only one. Add an entry at the top, `## [<x.y.z>] - <YYYY-MM-DD>`, with short points about what changes for the people who use or install Aptum.

## API and web together

Both apps are released in the same image. The web's API client is generated from the API code and Git ignores it. If you change the API contract, run `npm run api:generate` in `apps/web` and update the web code that uses it in the same pull request.

## Checks

Run the ones of the app you change, from its folder. If you change the API contract, run both.

**API**, in `apps/api`:

```bash
uv sync
uv run ruff check aptum_api tests
uv run lint-imports
uv run pytest
```

Without `MIGRATION_TEST_DATABASE_URL`, the tests that need Postgres are skipped, but CI runs them. The [API README](apps/api/README.md#tests-with-postgres) shows how to run them with a throwaway database, and how to name a [migration](apps/api/README.md#version-and-migrations).

**Web**, in `apps/web`:

```bash
npm install
npm run verify
npm run format:check
```

`npm run verify` generates the API client, then runs the lint, the module boundaries, the type check, the tests and the build.

**Docker image**, from the root, if you change the `Dockerfile`, `docker` or `compose.yml`:

```bash
docker build -t victorcastro/aptum:dev .
.github/scripts/smoke-install.sh dev
```

`lint-imports` and the module boundaries check the [dependency rules](docs/architecture.md#dependency-rules). CI also checks the workflows and scripts, and looks for secrets and known vulnerabilities.

## Code

- **No comments** in code, workflows, scripts or Dockerfiles. Use clear names, and explain the reasons in the pull request. The exceptions are directives that a tool reads (`# noqa`, `// oxlint-disable`, `# syntax=`, shebangs), the version next to an action pinned by SHA, and the notes in `.env.example` and `.gitignore`.
- **No private data.** This repository is public: no secrets, personal data or details of a real installation. Use `example.com` and invented people in tests and examples.
- **Tests** come with the change. Do not weaken one to make it pass.
- **Released migrations** are never edited: add another one, with a new API version. Each version has one migration at most.

## License

Aptum has the [MIT license](LICENSE). Your contributions are published under it.
