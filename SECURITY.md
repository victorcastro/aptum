# Security

## Supported versions

Only the latest version is supported. Fixes are published as a new version, not for earlier ones. The [changelog](CHANGELOG.md) shows the latest, and the [README](README.md#install) explains how to update.

## Report a vulnerability

Do not open a public issue or pull request.

1. Open the [**Security** tab](https://github.com/victorcastro/aptum/security) of the repository.
2. Choose **Report a vulnerability** and fill in the form.

Only the maintainers and the people they invite can read the report. Include the version of Aptum, the steps to reproduce the problem and what someone could do with it. Test only on an installation of your own, and never attach real CVs, passwords or API keys.

This is a free project, so there is no reward and no promised response time.

## What Aptum protects

- **Passwords** are stored as Argon2 hashes.
- **Sessions** last 14 days. The database keeps only a SHA-256 hash of each token, and the browser keeps the token in a cookie that JavaScript cannot read.
- **Password attempts** are limited to 10 for each account in 15 minutes.
- **Installation** requires a setup code that only someone with access to the server can see.
- **AI API keys** are encrypted before they are saved. The API never returns them, only their last 4 characters, and the backup file of **Backups** does not include them.
- **The API and the database** are not published by the included `compose.yml` and Dokploy template. Only the web is.

## What you must protect

- **HTTPS.** Aptum serves plain HTTP. Outside your own computer, put it behind a proxy with [HTTPS](README.md#advanced); otherwise passwords and CVs travel in clear.
- **The data directory** (`/data`, the `data` volume). It can hold:
  - `secrets.key`, which decrypts the AI API keys of every user;
  - `database.json`, the database address with its password;
  - `setup-code`, until the installation is finished.
- **The database password.** With `compose.yml` it is in the `secrets` volume; with Dokploy, in the **Environment** tab.
- **The database.** CVs, names and emails are not encrypted in it. Only the AI API keys are.
- **Backups.** A database dump and the file of **Backups** have the full content of the CVs, not encrypted. Keep them in a safe place. Keep a copy of `secrets.key` too, but apart from the database dump: together they reveal the AI API keys.
- **The server.** Whoever controls it, or can open a terminal in the container, can read everything, including the AI API keys, and change any password.
- **Updates.** Aptum does not update itself. Administrators see a notice when there is a new version, unless `UPDATE_CHECK` is `false`.

When a user saves an AI API key, lists the models, imports a CV, improves a text or asks for a review with AI, the server sends the key to the provider they chose, and to no one else. Importing a CV also sends that provider the text of the file, contact details included. Improving a text sends what the user wrote, the current text, the position or project, the company, the answers and the target role of the CV. A review with AI sends the target role and the texts of the CV, companies and schools included. The fields with the name, email, phone and links of the user are not sent. Aptum also tries to hide them inside the texts, but it can miss some, and a text can still identify someone.
