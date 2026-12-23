FROM node:26.13.0-slim@sha256:5adad64f9a1fca2d51972caa65983634c8a774eb300d72b20f7f2a0f60368072 AS build
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
RUN npm install -g $(node -p "require('./package.json').packageManager")
COPY shared/package.json shared/
COPY web/package.json web/
COPY docs/package.json docs/
RUN pnpm install --frozen-lockfile --filter ./web --filter ./docs
COPY shared shared
COPY web web
COPY docs docs
ARG PROTECTED_INFORMATION
RUN pnpm --filter ./web build
RUN pnpm --filter ./docs build

FROM caddy:2.11.9-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0
USER 1000
ENV PORT=5000
COPY web/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/web/dist /srv/web
COPY --from=build /app/docs/src/.vitepress/dist /srv/docs
EXPOSE 5000
