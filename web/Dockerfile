# syntax=docker/dockerfile:1
FROM node:26.13.0-slim@sha256:5adad64f9a1fca2d51972caa65983634c8a774eb300d72b20f7f2a0f60368072 AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
COPY --from=shared . /shared
ARG GIT_REV
RUN --mount=type=secret,id=protected_information,env=PROTECTED_INFORMATION \
  npm run build && npm prune --omit=dev

FROM node:26.13.0-slim@sha256:5adad64f9a1fca2d51972caa65983634c8a774eb300d72b20f7f2a0f60368072
USER node
WORKDIR /app
ENV NODE_ENV=production PORT=5000
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/dist dist
COPY package.json server.ts ./
EXPOSE 5000
CMD ["node", "server.ts"]
