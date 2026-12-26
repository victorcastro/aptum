# 0002. Each user brings their own AI key, encrypted outside the database

- **Status:** accepted
- **Date:** 2026-12-26

## Context

The AI features need a provider, and providers charge for use. Aptum has no central service that could pay or share a key. A key is worth money to whoever steals it, and copies of the database are common: backups, dumps and moves to another server.

## Decision

- Each user saves their own provider, model and API key. There is no key for the whole installation.
- The key is encrypted before it goes to the database. The encryption key is `secrets.key`, a file in the data directory that the API creates, readable only by its own user.
- The API never returns the key, only its last 4 characters. It is not in the backup file either.
- It is sent only to the fixed address of the provider the user chose.

## Consequences

- Each user pays for and controls their own use. Without a key, everything except the AI features works.
- A copy of the database alone does not reveal the keys. Someone with the database and the data directory, or with control of the server, can read them.
- If `secrets.key` is lost, the keys cannot be recovered and each user saves theirs again. The rest of the data is not affected.
- Several API processes would need the same `secrets.key`.
