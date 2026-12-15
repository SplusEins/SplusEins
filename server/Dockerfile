FROM node:26.13.0-slim@sha256:5adad64f9a1fca2d51972caa65983634c8a774eb300d72b20f7f2a0f60368072
WORKDIR /app
ENV NODE_ENV=production PORT=5000 HOST=0.0.0.0
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
COPY --from=shared . /shared
USER node
EXPOSE 5000
CMD ["node", "server.ts"]
