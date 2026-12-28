# 0014. Separate Server and Web Images on One Origin

- **Status:** Accepted
- **Date:** 2026-12-27

## Context

[ADR 0008](0008-single-origin-server-and-runtime-config.md) has the NestJS server serve the built web app, the API and Socket.IO on one port. [ADR 0009](0009-two-layer-docker-compose-deployment.md) ships that process as one Docker image, with an optional Caddy overlay for HTTPS.

With a Version per Project ([ADR 0013](0013-notch-workspace-with-a-version-per-project.md)), `server` and `web` are released separately, but one image holds both, so only the product's Version can name it. Every update also restarts the one process, and the server keeps every Room in memory, so even a web-only release ends the running games. The browser still needs a single origin: Spotify's redirect address, the runtime config from `GET /api/config` and the Socket.IO connection all assume the page's own origin.

## Decision

We build two images and keep one origin.

- **`track-arcade-server`** runs the NestJS server with the API and Socket.IO only. It no longer serves the web build. It listens on `SERVER_PORT` (3001), bound to `127.0.0.1`.
- **`track-arcade-web`** is Caddy with the Vite build. It is the only public entry point, on `PORT` (3000). It serves the static files with a fallback to `index.html`, and proxies `/api/*` and `/socket.io/*` to the server. With the HTTPS overlay, the same Caddy serves `PUBLIC_URL` with automatic certificates, so the separate Caddy service goes.
- Each image is built only from its own project, `contracts` and the shared root configuration, so a change to one part leaves the other image, and its container, untouched. The `image` targets tag each image with its project's Version, and Compose uses `local` because it can't read `notch.toml`.
- `compose.yaml` runs both with host networking, so the server still detects the machine's network address. The join address stays `PUBLIC_URL`, or `http://<detected address>:<PORT>` when it is not set. `PORT` is now the public port, not the server's.
- From ADR 0008, the runtime config through `GET /api/config` and the single origin stay. From ADR 0009, the images are still built from a checkout and not published to a registry, Linux is the supported platform, and releases ship no artifacts.
- Development is unchanged ([ADR 0010](0010-single-origin-development-server.md)): the server alone runs Vite as middleware on `PORT`.

## Alternatives

- **One image, tagged with the product's Version**: accurate since the product bundles both parts, and the least work. It lost because every update would still restart the server and end the games in progress, and the tag would not say which server and web it holds.
- **Two origins with CORS**: each image stands alone, but the web app would need a configured server address, and the Spotify redirect and the dev setup would differ from production.
- **nginx for the web image**: just as able to serve and proxy, but HTTPS would still need the Caddy overlay in front of it, which means two proxies.
- **Server keeps serving the build as a fallback**: lets you run without Docker, but it leaves two production paths to keep working.

## Consequences

- A web-only update no longer ends running games, and each image can carry its own project's Version.
- Production now runs two containers. A Socket.IO connection passes through Caddy (WebSocket upgrades are proxied as-is).
- Running the built app without Docker (`npm start`) goes away. `docker compose up --build` is the way to check what ships.
- The server's dev and production paths now differ more: only dev serves web files.
- See [spec 0005](../specs/0005-separate-server-and-web-images.md).
