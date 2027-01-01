<div align="center">

<img src="docs/brand/aptum-icon.svg" alt="" width="64">

# Aptum

**A clear CV, ready to send.**

Fill in simple forms, keep a CV for each type of job and download it as PDF or Word.<br>
Free and open source. Your data stays with you.

[Install](#install) · [Questions](#questions) · [Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)

[![Version](https://img.shields.io/docker/v/victorcastro/aptum?sort=semver&label=version&color=E05D38)](CHANGELOG.md) [![Security](https://github.com/victorcastro/aptum/actions/workflows/security.yml/badge.svg?branch=main)](https://github.com/victorcastro/aptum/actions/workflows/security.yml) [![CodeQL](https://github.com/victorcastro/aptum/actions/workflows/codeql.yml/badge.svg?branch=main)](https://github.com/victorcastro/aptum/actions/workflows/codeql.yml) [![License: MIT](https://img.shields.io/github/license/victorcastro/aptum?color=555)](LICENSE)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/demo-dark.webp">
  <img src="docs/images/demo-light.webp" alt="Aptum in use: a CV, its edit form, the list of CVs, two PDF templates and the Word export" width="100%">
</picture>

</div>

## Install

You do not need to know how to program. Aptum brings its own database, and a setup page in your browser asks for the rest.

| | Best for |
| --- | --- |
| [**On a server with Dokploy**](#on-a-server-with-dokploy) | Opening it from any device, or sharing it |
| [**On your computer**](#on-your-computer) | Trying it, or using it alone |

### On a server with Dokploy

For a server with [Dokploy](https://docs.dokploy.com/docs/core/installation) already installed.

Names in parentheses are the ones used before Dokploy 0.32.

1. In your project, choose **Create** (**Create Service**) and then **Template**.
2. Press the **Template source** button next to the search box, paste this address and press **Apply** (paste it in the **Base URL** field):

   ```text
   https://raw.githubusercontent.com/victorcastro/aptum/stable/dokploy
   ```

3. Choose **Aptum**, then **Create**.
4. Open the new service. In its **Environment** tab, copy the value of `APTUM_SETUP_CODE`.
5. Press **Deploy** and wait until it finishes.
6. Open the address shown in **Networking** (**Domains**), paste the code and create your account.

**Your own domain.** Add it in **Networking** (**Domains**) with HTTPS turned on and press **Deploy** again. Aptum adapts by itself.

**Update.** Make a backup first. Then, in **Environment**, change `APTUM_VERSION` to the [latest version](CHANGELOG.md) and press **Deploy**.

### On your computer

1. Install [Docker Desktop](https://www.docker.com/products/docker-desktop/) and open it.
2. Download [`compose.yml`](https://raw.githubusercontent.com/victorcastro/aptum/main/compose.yml) into a new folder.
3. Open a terminal in that folder and run:

   ```bash
   docker compose up -d
   docker compose logs aptum
   ```

4. Copy the setup code, which is between two lines of `=`, open http://localhost:3000 and create your account.

**Update.** Make a backup first. Then run `docker compose pull` and `docker compose up -d`.

## Questions

<details>
<summary><strong>What is an ATS?</strong></summary>

An applicant tracking system: the program many companies use to receive and filter CVs. If it cannot read yours, a recruiter may never see it. The CVs of Aptum have a simple layout on purpose, so these programs can read them.

</details>

<details>
<summary><strong>Does it work for any profession?</strong></summary>

Yes. You write your own experience, studies and skills, and you can keep up to 5 CVs, one for each type of job you look for.

</details>

<details>
<summary><strong>Where is my data?</strong></summary>

In the database of your own installation, on your computer or your server. Google Analytics is off unless you set it up. AI is optional: only if you save your own API key and import a file, improve a text or ask for a review, that text is sent to the AI provider you chose.

</details>

<details>
<summary><strong>Can I save a copy of my CVs, or move them to another Aptum?</strong></summary>

Yes. In **Backups**, in the sidebar, press **Download backup** and choose the CVs. The file has all their content, so keep it in a safe place. To use it, press **Restore backup** in this Aptum or in another one.

</details>

<details>
<summary><strong>Which languages does it support?</strong></summary>

The interface is in English.

</details>

<details>
<summary><strong>I forgot my password</strong></summary>

Another administrator can reset it from Aptum. If you are the only one, open a terminal in the `aptum` container and run this with your email. In Dokploy, it is in the **Containers** tab, in the actions menu of that container. On your computer, it is in the **Exec** tab of the container in Docker Desktop. It asks for the new password:

```bash
python -m aptum_api.modules.users.cli set-password --email you@example.com
```

</details>

## Advanced

<details>
<summary><strong>Settings</strong></summary>

For `compose.yml`. All are optional. Put them in a `.env` file next to it.

| Variable | Default | Purpose |
| --- | --- | --- |
| `APP_URL` | none | Public address, for example `https://cv.example.com`. Without it, Aptum takes HTTP or HTTPS from each request. |
| `APTUM_PORT` | `3000` | Port on the host. |
| `APTUM_VERSION` | `latest` | Image tag, for example `0.1.0`. |
| `APTUM_SETUP_CODE` | generated | Setup code of your own. |
| `DATABASE_URL` | none | External Postgres. Skips the database step of the installer. |
| `GA_ID` | none | Google Analytics 4 measurement ID. |
| `UPDATE_CHECK` | `true` | Tells administrators when there is a new version. For that, the server asks Docker Hub at most once an hour, and when an administrator chooses **Check for updates**; it sends nothing about you or your CVs. `false` turns it off. |

</details>

<details>
<summary><strong>HTTPS</strong></summary>

Aptum serves plain HTTP on its port. For HTTPS, put a reverse proxy in front (Caddy, Traefik, nginx) that forwards the `Host` header and sets `X-Forwarded-Proto`; session cookies are then `Secure`. If your proxy cannot set that header, set `APP_URL` to your `https://` address.

</details>

<details>
<summary><strong>Back up</strong></summary>

This saves the whole installation, with every user. To save only your own CVs, use **Backups** in Aptum.

All the data is in Postgres, except the key that encrypts the AI API keys, in the data volume of `aptum`. Without it, each user saves theirs again in **AI Assistant**. From the folder of `compose.yml`:

```bash
docker compose exec -T postgres pg_dump -U aptum aptum > aptum.sql
```

With Dokploy, the **Backups** tab can schedule them: a PostgreSQL backup of the service `aptum-db`, database `aptum`, user `aptum`. To make one by hand, run this on the server:

```bash
docker exec <aptum-db container> pg_dump -U aptum aptum > aptum.sql
```

If you use an external database, back it up with its own tools. Updating runs the migrations when the container starts. `docker compose down` keeps your data; `docker compose down -v` deletes it.

</details>

<details>
<summary><strong>Restore</strong></summary>

This replaces the current database with the backup:

```bash
docker compose stop aptum
docker compose exec -T postgres dropdb -U aptum --force aptum
docker compose exec -T postgres createdb -U aptum aptum
docker compose exec -T postgres psql -q -v ON_ERROR_STOP=1 -U aptum aptum < aptum.sql
docker compose up -d
```

To go back to the version that made the backup, set `APTUM_VERSION` before the last command. On a new server, run `docker compose up -d` first, restore, and enter the setup code: Aptum finds your data and goes straight to sign-in.

</details>

## Development

| Path | Contents |
| --- | --- |
| [`apps/api`](apps/api/README.md) | FastAPI backend, Postgres with pgvector |
| [`apps/web`](apps/web/README.md) | Next.js web client and installer |
| `dokploy` | Dokploy template |
| [`docs`](docs/architecture.md) | Architecture and [decisions](docs/decisions/README.md) |

To take part, read [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md).

With Docker, [uv](https://docs.astral.sh/uv/) and Node.js 22 or newer installed, one command starts everything on macOS or Linux:

```bash
./scripts/run-develop.sh
```

It creates a temporary database with demo users and starts the API and the web, which reload when you save. Sign in at `http://localhost:3000` as `admin@aptum.test` with the password `aptum-local-demo`. `Ctrl+C` stops everything and deletes the database.

To run each app separately, follow its README. To build and test the image:

```bash
docker build -t victorcastro/aptum:dev .
.github/scripts/smoke-install.sh dev
```
