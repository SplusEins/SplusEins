# AGENTS.md

Guidance for coding agents working in this repository.

## Structure

One pnpm workspace. Versions used by several packages live in the `catalog` of `pnpm-workspace.yaml`. `.nvmrc`, `.prettierrc`, `tsconfig.base.json` and `eslint.rules.ts` in the root are shared.

- `server/`: Express 5 API in TypeScript, served at `/api`
- `web/`: Vue 3 SPA in TypeScript (Vite, Vuetify, Pinia, PWA)
- `docs/`: VitePress docs in German, served at `/docs`. `konfiguration.md` documents every env var, `server.md` the API, `deployment.md` the Dokku setup.
- `e2e/`: Playwright tests of the built server and web, upstreams faked by `server/e2e/fake-upstream.mts`
- `shared/`: `@spluseins/shared`, used by server and web: `api.ts` and the JSON data
- `app/`: generated Android TWA wrapper, not maintained by hand

`server/` and `web/` (including the docs) are Dokku apps, deployed as images built from their `Dockerfile` with the repository root as context. `deploy.yml` deploys all of them on push to `master`, `deploy-dev.yml` deploys the staging apps on demand.

## Commands

```bash
# server/
pnpm dev             # API at 127.0.0.1:3001/api, loads server/.env (SKED_USER, SKED_PASSWORD)
pnpm typecheck       # tsc, including tests
pnpm vitest run tests/SkedParser.test.ts   # single file
pnpm vitest run -u   # update parser snapshots after an intended parser change

# web/
pnpm dev:remote      # Vite on :3000 against https://spluseins.de/api
pnpm dev:local       # against a local server/
pnpm typecheck       # vue-tsc -b: the app, its tests and the Node files

# every package
pnpm test / lint / lintfix / fmt / fmt:check
```

CI runs server `lint, fmt:check, typecheck, build, test` and web `lint, fmt:check, typecheck, test, build`. Run the same before pushing.

Server tests mock `fetch` with fixtures from `server/tests/fixtures/`, so they need no Ostfalia credentials. `vitest.config.ts` sets `TZ=America/New_York` so results cannot depend on the server time zone, and `CACHE_DISABLE=true`.

## Timetables

`timetable-config.yaml` is the input of the Python tool in `sked_parser/` (uv, pytest, ruff). The daily `timetables.yml` workflow runs it and opens a PR that regenerates `shared/timetables.json`. Never edit those by hand.

A plan request goes `controllers/splus.ts` -> `lib/SplusApi.ts` (fetches from Ostfalia with Basic Auth, retries 5xx) -> `lib/SkedParser.ts` (branches on `timetable.type` and, for `graphical`, per faculty) -> rooms resolved via `lib/Room/` -> cached -> `createEvent` in `model/SplusEinsModel.ts`, which censors lecturer names unless `CENSOR_DISABLE` and derives a stable id from the title. Room and info HTML is sanitized because the client renders it.

## Server

- `config.ts` is the only place that reads env vars; an invalid number aborts startup.
- `lib/cache.ts` is a file cache (`cached(key, ttl, load)`) with one JSON file per key under `CACHE_PATH`. It deduplicates concurrent loads and never caches failures. Values always go through JSON, which the return type `Jsonify<T>` from type-fest reflects, so models use ISO strings instead of `Date`s.
- Validate external JSON with type guards (`lib/isRecord.ts`) instead of casts.
- Strict TypeScript (`strictTypeChecked` lint, `noUncheckedIndexedAccess`): narrow missing values instead of `!` or `as`.

## Web

- API response types live in `shared/api.ts` (no imports) and reach the web app only via `import type` in `src/types.ts`.
- `src/stores/persist.ts` saves parts of the `ui`, `splus` and `mensa` stores to `localStorage`. Saved timetables are only ids that contain the semester (e.g. `_ws26`), and ids of other semesters are dropped on startup, so a semester change needs no migration. Bump `VERSION` only when the saved format changes. Version 18 code still uses the old `spluseins` key, so only read it, never write it.
- `__TEAM__` and `__VERSION__` are build-time constants from `vite.config.ts`. `__TEAM__` ends up in the client bundle.
- `/api` and `/docs` are always proxied, by Vite in dev and by Caddy (`web/Caddyfile`) in production, which also serves `dist/` and answers unknown paths with `index.html`.
- The service worker caches `/api/*` NetworkFirst, except `/api/ics/`.
