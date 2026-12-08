# AGENTS.md

SplusEins is a German web app for Ostfalia students: timetables, mensa menus, university news and bus departures for the four campuses (Wolfenbüttel, Wolfsburg, Salzgitter, Suderburg).

## Layout

One pnpm workspace on Node 26:

- `server/`: Express API at `/api`. One controller per feature (`events` timetables, `ics`, `mensa`, `news`, `bus`), upstream clients and parsers in `lib/`. All upstream data is cached by `lib/cache.ts`.
- `web/`: Vue 3, Vuetify and Pinia PWA, with `pages/`, `components/`, `stores/` and `lib/`.
- `shared/`: `@spluseins/shared`, the API types (`api.ts`) and the data used by both (`timetables.json`, `locationOfFaculty.json`).
- `sked_parser/` with `timetable-config.yaml`: Python tool that finds all timetables on stundenplan.ostfalia.de. A daily workflow opens a PR that regenerates `shared/timetables.json`, never edit it by hand.
- `docs/`: VitePress docs in German at `/docs`, for users (`benutzer.md`) and developers.
- `e2e/`: Playwright tests against the real server and the built web, with faked upstreams.
- `app/`: generated Android TWA wrapper.

## Domain

- Timetables come from stundenplan.ostfalia.de in several formats per faculty (graphical HTML, list, CSV, intranet) and are parsed in `server/lib/SkedParser.ts`. Lecturer names are censored unless `CENSOR_DISABLE` is set.
- Timetable ids contain the semester (e.g. `b_stgrp_ai_1_ws26`). Saved plans, links and ICS feeds of an old semester simply stop working, which is intended: no migrations.
- Users pick one campus once, pages use it.
- Other upstreams: Studentenwerk OstNiedersachsen (mensa), ostfalia.de (news), Transitous (bus).

## Commands

```bash
pnpm install                        # once, in the root
pnpm lint / fmt / typecheck / test  # in the root runs every package, like CI
cd web && pnpm dev:remote           # web on :3000 against the live API, no credentials needed
cd web && pnpm build && cd ../e2e && pnpm test
```

`pnpm dev` in `server/` needs `SKED_USER` and `SKED_PASSWORD` in `server/.env`.

## Conventions

- Code and comments in English, UI text and docs in German. Keep comments minimal.
- Node runs `.ts` files directly (no build outside `web/` and `docs/`): import with `.ts` extensions, use only erasable syntax (no enums, namespaces, parameter properties).
- Dependencies used by several packages go in the `catalog` of `pnpm-workspace.yaml`.
- Strict TypeScript: narrow instead of `!` or `as`, validate external JSON with type guards.
- Env vars are read only in `server/config.ts` and documented in `docs/src/konfiguration.md`.
- Tests use fixtures (`server/tests/fixtures/`), never live upstreams or the synced `timetables.json`.
- Vuetify: prefer props and defaults over custom CSS, never override internal classes.
- Docs: keep developer docs correct with minimal edits, never edit the user docs.
- Be gentle with stundenplan.ostfalia.de: no bulk fetching.
