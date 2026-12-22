# SplusEins

![GitHub Deploy Workflow Status](https://img.shields.io/github/actions/workflow/status/SplusEins/SplusEins/deploy.yml?branch=master&label=deploy)
![Uptime Robot ratio (30 days)](https://img.shields.io/uptimerobot/ratio/m795347002-a5e4975288ba00e8715fe00b?label=uptime)

## Issues

Please report any bugs or feature requests to the [GitHub issue tracker](https://github.com/SplusEins/SplusEins/issues) or write us a mail.

## Contributing

Contributions very much welcome! Feel free to write us a mail if you have any questions or just open a new issue. The developer docs (German) are in [`docs/`](docs): [operations and maintenance](docs/betrieb.md) and [rooms in OpenStreetMap](docs/osm.md). The API endpoints are described in `server/controllers/`.

## Installation

Follow the next steps if you want to develop/build locally.

The repository is one [pnpm](https://pnpm.io) workspace. Install pnpm (`npm install -g pnpm`), then run `pnpm install` once in the repository to install the dependencies of all packages.

### Setup frontend

```bash
cd web/

# install correct node version (might be optional)
nvm install

# Either run with the remote API (at spluseins.de/api)
pnpm dev:remote
# Or use the local API, when developing the backend (see below)
pnpm dev:local

# Then open http://localhost:3000
```

The frontend is a single page app built with [Vue 3](https://vuejs.org), [Vite](https://vite.dev), [Vuetify](https://vuetifyjs.com), [Pinia](https://pinia.vuejs.org) and [Vue Router](https://router.vuejs.org):

- `src/pages/`: one component per page, the URLs are defined in `src/router.js`
- `src/components/`: building blocks of the pages
- `src/stores/`: data shared between components, e.g. the current timetable
- `src/lib/`: helper functions, e.g. for API requests
- `public/`: files which are served as they are

`pnpm build` creates the production build in `dist/`, `pnpm preview` serves it.

```bash
# run the tests in tests/unit/
pnpm test
```

### Setup backend

```bash
cd server/
```

Add your ostfalia credentials to `server/.env`. `pnpm dev` loads this file.

```bash
# ./server/.env
SKED_USER=idxxxxxx
SKED_PASSWORD=your_ostfalia_pw
```

```bash
# install correct node version (might be optional)
nvm install

# start dev api at localhost:3001/api
pnpm dev

# run the tests
pnpm test
```

All settings are environment variables, read in `server/config.ts`:

- `HOST`: host of the server (default `127.0.0.1`)
- `PORT`: port of the server (default `3001`)
- `SKED_USER`, `SKED_PASSWORD`: login for stundenplan.ostfalia.de
- `CENSOR_DISABLE`: if set, lecturer names are not shortened
- `CACHE_PATH`: where cached data is stored (default `/tmp/spluseins-cache`)
- `CACHE_DISABLE`: if set, nothing is cached
- `SPLUS_CACHE_SECONDS`, `MENSA_CACHE_SECONDS`, `NEWS_CACHE_SECONDS`, `BUS_CACHE_SECONDS`: cache durations (defaults `10800`, `7200`, `10800`, `60`)

The server does not start if a number is invalid.
