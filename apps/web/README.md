# Aptum Web

Web client and installer for the [Aptum API](../api/README.md).

**Stack:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, shadcn/ui on Base UI, TanStack Query and Table, react-hook-form with zod, orval, Vitest.

## Local development

Requires Node.js 22 or newer, [uv](https://docs.astral.sh/uv/) and a running API.

```bash
npm install
cp .env.example .env.local   # the defaults work with a local API
npm run dev                  # http://localhost:3000
```

| Variable | Default | Purpose |
| --- | --- | --- |
| `API_URL` | `http://127.0.0.1:3001` | Internal address of the API. Only the Next.js server calls it, never the browser. |
| `APP_URL` | none | Public address. `https://` turns on `Secure` cookies. Without it, they follow the protocol of each request (`X-Forwarded-Proto`). |
| `GA_ID` | none | Google Analytics 4 measurement ID. |
| `UPDATE_CHECK` | `true` | The server looks for a newer image in Docker Hub, at most once an hour, and administrators see a notice in the menu. They can also choose **Check for updates** there. `false` turns off both. |

The server reads them at runtime, so one build works with any values.

## Scripts

| Script | What it does |
| --- | --- |
| `npm run verify` | API client, lint, module boundaries, typecheck, tests and build. Run it before pushing. |
| `npm run lint` | oxlint; warnings fail. |
| `npm run lint:boundaries` | dependency-cruiser; checks which folders import which. |
| `npm run typecheck` | TypeScript, without output files. |
| `npm test` | Vitest, once. `npm run test:watch` watches. |
| `npm run format` | oxfmt. |
| `npm run api:generate` | Generates the API client. `npm run dev` and `npm run verify` do it too. |

## Version

The web has its own version, in `package.json`. Raise it, then run `npm install`, whenever something in `apps/web` changes. The menu and the installer show the public version instead, read from the root `VERSION` at build time. **System info** shows both.

## API client

[orval](https://orval.dev) generates everything under `src/lib/api/generated/` from the code in `apps/api`: types, TanStack Query hooks and zod schemas. Git ignores those files, so never edit them by hand. After cloning, or after a change in the API contract, generate them again. The API does not have to be running:

```bash
npm run api:generate
```

CI and the Docker image generate their own. If a change in the API breaks the web, its type check fails.

## Sessions and installation

- `/api/auth/session` signs in and keeps the API token in an httpOnly cookie. Browser JavaScript never sees it.
- The browser calls `/api/proxy/*`, which adds the token and forwards the request to the API.
- `src/proxy.ts` sets the Content-Security-Policy and redirects: to `/setup` until Aptum is installed, to `/login` without a session, and to `/unavailable` when the API or its database does not answer.
- `/api/setup/*` forwards only the setup endpoints. A finished installation clears the session cookie that an earlier one may have left.

## CV addresses

A CV lives at `/dashboard/cv/<id>` and its export page at `/dashboard/cv/<id>/export?format=word`. The ID in the address decides which CV the tab works on, and every request to `/cvs/current` and the paths under it sends it as `X-Aptum-CV`. `/dashboard/cv` opens the current CV, or the default one.

## Project structure

```
src/
  app/             pages and route handlers
  features/        components, hooks, schemas and lib of each feature
  components/      shared components; ui/ holds shadcn/ui
  lib/api/         fetcher and generated client
  lib/auth/        session of the tab and addresses of the app
  lib/cvs/         CV that the tab works on, and its addresses
  lib/server/      runtime configuration and installation state
  test/            shared test helpers; flows/ tests several features together
  proxy.ts         redirects and Content-Security-Policy
```

Features about the CV:

| Feature | What it holds |
| --- | --- |
| `cvs` | The list of CVs, switching between them, and the hooks and forms of the current CV. |
| `cv-editor` | The page that shows and edits one CV. |
| `cv-start` | The first steps of an empty CV. |
| `cv-import` | Fills an empty CV from a PDF or Word file, with the user’s AI provider. |
| `cv-export` | The export page. |
| `cv-review` | The **CV review** panel: the score, the points to improve and the review with AI. |
| `ai-writing` | The **Improve with AI** button and its dialog, for the summary, the experiences and the projects. |

`ai-settings` holds the **AI Assistant** page, in the **Settings** group of the menu: the switch, the connection and the model, one card each. Put a new setting about AI there. `useAiAccess` says whether AI can be used: show an option of AI only with `canUseAi`, or link to `AI_KEY_PATH` when the user needs to know that it exists. The API also refuses the requests while AI is off.

`ai-writing` knows nothing about the CV: each form passes its current text and receives the new one. The dialog never saves. The form does, with its own button, and `FormSheet` asks before it closes with a new text that is not saved (`hasNewText`).

`cv-review` shows what the API answers and has no rules of its own. It does not know the forms: `cv-editor` gives it one action for each finding. `findingTarget`, in `cv-editor/lib/entry-form.ts`, chooses the form, the entry and the field, or the section when the finding is about all of it. The form receives them in `focus`, and `FormSheet` looks for the field by its `data-field`.

- The score is refreshed with the CV. A new hook that saves a part of the CV calls `useInvalidateCurrentCv` or `useStoreCurrentCv`, which already do it.
- Each part of the CV reacts to the review with AI. `CvReviewProvider` shares its state, and `partReview`, in `cv-review/lib/part-review.ts`, decides the status of each part: `idle`, `reviewing`, `flagged` or `changed`. Build a new part with `ReviewedCard` or `ReviewedEntry`, and put a `ReviewMark` beside its title. Only the findings of the AI highlight a part, not those of the rules.
- The review with AI is not saved in the server. It stays in the query cache, one for each CV, until the page is reloaded. If the content of the CV changes, the panel says so and keeps it.

## Module boundaries

`npm run lint:boundaries` fails when:

- a feature imports from one in its own layer or in a later one. The layers are in `FEATURE_LAYERS`, in `.dependency-cruiser.mjs`; add each new feature there. Its tests follow the same rule.
- a chain of imports leaves a feature and comes back to the same file.
- code outside `src/app` imports from `src/app`.
- `src/lib` or `src/components/ui` import a feature.
- code that is not a test imports from `src/test` or from the `test` folder of a feature.

When two features need the same code, move it to an earlier feature or to `src/lib`.

## Where a test goes

- Next to the file it covers, with the same name: `x.tsx` and `x.test.tsx`. For one theme of a large file, use `x.<theme>.test.tsx`.
- In `src/test/flows/` when it needs a feature that its own feature may not import.
- Shared helpers live in `src/test/`: `http.ts`, `render.tsx`, `dom.ts` and `fixtures.ts`. Data that only one feature uses goes in `src/features/<name>/test/`.

## Credits

Based on [next-shadcn-dashboard-starter](https://github.com/Kiranism/next-shadcn-dashboard-starter), MIT. See the root [`LICENSE`](../../LICENSE).
