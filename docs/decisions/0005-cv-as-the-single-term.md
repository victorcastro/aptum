# 0005. "CV" as the single term, and backup format 1

- **Status:** accepted
- **Date:** 2026-12-26

## Context

The first versions called each CV a "profile". Since 0.3.0 the interface says "CV", but the code, the API and the database kept "profile", while a module called `cv` only exported files. Two words for the same thing, and one word for two things, make the code hard to follow.

People already keep backup files, and those files use the key `profiles`.

## Decision

- The only term is "CV", in the interface, the code, the API and the database: the module `cvs`, the routes `/cvs`, the tables `cvs`, `cv_languages` and `cv_skills`, the field `cv_id` and the header `X-Aptum-CV`. The module that creates the files is `cv_export`.
- "Profile" stays only where it means something else, such as a LinkedIn profile, and in the migrations already released.
- The backup file does not change: `format_version` stays at 1, with the same keys, `profiles` included. A test restores a literal file of that format.

## Consequences

- Routes, fields and the header change without a transition period. The web is released with the API, so it changes at the same time; any other client of the API has to be updated.
- A migration renames the tables and columns and keeps the data. As with other migrations, make a backup before updating.
- Files saved with earlier versions can still be restored, and the schemas of the file keep an old name on purpose.
- `format_version` goes up only when old files stop being readable.
