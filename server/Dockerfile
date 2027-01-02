FROM node:26.15.1-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e AS build
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN npm install -g $(node -p "require('./package.json').packageManager")
COPY shared shared
COPY server server
RUN pnpm install --frozen-lockfile --prod --filter ./server

FROM node:26.15.1-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e
USER node
WORKDIR /app/server
ENV NODE_ENV=production PORT=5000 HOST=0.0.0.0
COPY --from=build /app /app
EXPOSE 5000
CMD ["node", "server.ts"]
