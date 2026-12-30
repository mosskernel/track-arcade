# syntax=docker/dockerfile:1
#
# The web image: Caddy serving the built web app and proxying the API and the
# live game connection to the server. Built with the repository root as the
# context: `docker build -f apps/web/Dockerfile .`.

# Build stage: install the dependencies, then bundle the web app with Vite.
# Only the files the web build reads are copied, so a change to the server
# leaves every layer cached.
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.base.json ./
COPY libs/contracts libs/contracts
COPY apps/web apps/web
RUN npx vite build --config apps/web/vite.config.mts

# Runtime stage: Caddy and the static files, no Node.js.
FROM caddy:2-alpine AS runtime
# SITE_ADDRESS is Caddy's site address; Compose and the HTTPS overlay set it.
# SERVER_PORT is where the server listens, on the same host.
ENV SITE_ADDRESS=:3000 SERVER_PORT=3001
# An unprivileged user that owns Caddy's data (certificates) and config state.
# The caddy binary keeps cap_net_bind_service, so it can still bind 80 and 443.
# Its uid and gid are pinned, so the owner of files in the HTTPS overlay's
# volumes stays the same across rebuilds (the setup guide's upgrade step uses
# them); neither is taken in caddy:2-alpine.
RUN addgroup -S -g 1001 caddy \
    && adduser -S -D -H -u 1001 -G caddy caddy \
    && chown -R caddy:caddy /data /config
COPY apps/web/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist/apps/web /srv
USER caddy
