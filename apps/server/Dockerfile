# syntax=docker/dockerfile:1
# The server's image: the API and Socket.IO, without the web app. Build it with
# the repository root as context (scripts/build-image.sh server, or Compose).
# It copies only what the server is built from, so a change elsewhere leaves
# every layer cached.

# Build stage: install all dependencies and bundle the server with esbuild.
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.base.json ./
COPY libs/contracts ./libs/contracts
COPY apps/server ./apps/server
RUN node apps/server/esbuild.config.cjs

# Runtime stage: only the server bundle and the production dependencies.
FROM node:22-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist/apps/server ./dist/apps/server
# Run as the unprivileged user that the base image provides.
USER node
# Compose's default SERVER_PORT; with host networking this is documentation only.
EXPOSE 3001
CMD ["node", "--enable-source-maps", "dist/apps/server/server.js"]
