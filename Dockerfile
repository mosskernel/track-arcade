# syntax=docker/dockerfile:1

# Build stage: install all dependencies and run the server and web bundlers.
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN node apps/server/esbuild.config.cjs \
    && npx vite build --config apps/web/vite.config.mts

# Runtime stage: only the built output and the production dependencies.
FROM node:22-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
# Run as the unprivileged user that the base image provides.
USER node
EXPOSE 3000
CMD ["node", "--enable-source-maps", "dist/apps/server/server.js"]
