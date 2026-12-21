# syntax=docker/dockerfile:1
FROM node:26.13.0-slim@sha256:5adad64f9a1fca2d51972caa65983634c8a774eb300d72b20f7f2a0f60368072 AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
COPY --from=shared . /shared
ARG GIT_REV
RUN --mount=type=secret,id=protected_information,env=PROTECTED_INFORMATION \
  npm run build

FROM node:26.13.0-slim@sha256:5adad64f9a1fca2d51972caa65983634c8a774eb300d72b20f7f2a0f60368072 AS docs-build
WORKDIR /docs
COPY --from=docs package*.json ./
RUN npm ci
COPY --from=docs . .
RUN npm run build

FROM caddy:2.11.9-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0
USER 1000
ENV PORT=5000
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv/web
COPY --from=docs-build /docs/src/.vitepress/dist /srv/docs
EXPOSE 5000
