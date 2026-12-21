# SplusEins

![GitHub API Workflow Status](https://img.shields.io/github/actions/workflow/status/SplusEins/SplusEins/build-server.yml?branch=master&label=api%20build)
![GitHub Web Workflow Status](https://img.shields.io/github/actions/workflow/status/SplusEins/SplusEins/build-web.yml?branch=master&label=web%20build)
![GitHub Deploy Workflow Status](https://img.shields.io/github/actions/workflow/status/SplusEins/SplusEins/deploy.yml?branch=master&label=deploy)
![Uptime Robot ratio (30 days)](https://img.shields.io/uptimerobot/ratio/m795347002-a5e4975288ba00e8715fe00b?label=uptime)

[SplusEins documentation](https://spluseins.de/docs/benutzer.html)

## Issues

Please report any bugs or feature requests to the [GitHub issue tracker](https://github.com/SplusEins/SplusEins/issues) or write us a mail.

## Contributing

Contributions very much welcome! Feel free to write us a mail if you have any questions or just open a new issue. Don't forget to check out the [project documentation](https://spluseins.de/docs).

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

Add your ostfalia credentials to `server/.env`. `pnpm dev` loads this file, all settings are listed in the [configuration docs](https://spluseins.de/docs/konfiguration.html).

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

### Setup documentation

`cd docs/`

```bash
# serve docs at http://localhost:8080/docs/
pnpm dev
```
