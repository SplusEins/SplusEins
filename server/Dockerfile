FROM node:26.13.0-slim@sha256:5adad64f9a1fca2d51972caa65983634c8a774eb300d72b20f7f2a0f60368072 AS build
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN npm install -g $(node -p "require('./package.json').packageManager")
COPY shared shared
COPY server server
RUN pnpm install --frozen-lockfile --prod --filter ./server

FROM node:26.13.0-slim@sha256:5adad64f9a1fca2d51972caa65983634c8a774eb300d72b20f7f2a0f60368072
USER node
WORKDIR /app/server
ENV NODE_ENV=production PORT=5000 HOST=0.0.0.0
COPY --from=build /app /app
EXPOSE 5000
CMD ["node", "server.ts"]
