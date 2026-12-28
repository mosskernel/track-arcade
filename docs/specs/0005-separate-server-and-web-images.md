# 0005. Separate server and web images

- **Status:** Accepted
- **Date:** 2026-12-27

## Problem

The server and the web app now have their own Versions ([spec 0004](0004-notch-workspace-and-versioning.md)), but they ship in one Docker image, built by one process that serves the API, Socket.IO and the web build ([ADR 0008](../adr/0008-single-origin-server-and-runtime-config.md), [ADR 0009](../adr/0009-two-layer-docker-compose-deployment.md)). Only the product's Version can name that image, so it can't say which server and which web app it holds.

Every update also rebuilds and restarts that one process. The server keeps every Room in memory, so even a release that only changes the phone controller's CSS ends every running game.

## Behaviour

**Two images, one address.** An operator runs `docker compose up -d --build` as before. Compose builds and starts two containers:

- **server** (`track-arcade-server`): the NestJS server, with the API and Socket.IO only. It listens on `127.0.0.1:${SERVER_PORT}` (3001), so only the web container reaches it.
- **web** (`track-arcade-web`): Caddy with the built web app. It listens on `PORT` (3000), serves the app's files, answers any other page path (`/host`, `/join/ABCD`) with `index.html`, and proxies `/api/*` and `/socket.io/*` to the server.

Phones and the host screen use `http://<machine address>:3000` exactly as today. The QR code still shows `PUBLIC_URL`, or `http://<detected network address>:<PORT>` when it is not set, so it points at Caddy, not at the server.

**HTTPS.** `docker compose -f compose.yaml -f compose.https.yaml up -d` makes the web container serve `PUBLIC_URL` (`https://arcade.example.com`) on ports 80 and 443 with automatic certificates, kept in volumes across rebuilds. No separate Caddy service runs.

**Updating one part restarts only that part.** Each image is built only from its own project, `contracts` and the shared root configuration. A release that changes only web therefore rebuilds only the web image, and Compose recreates only the web container. Games in progress on the server keep running, and phones reconnect to the new web container on their own.

> Lea runs Track Arcade on a home server. During a party she pulls `master` after the release of v1.0.3, which only contains web@1.0.3, and runs `docker compose up -d --build`. Compose recreates `web`, and `server` stays up. The game on the TV carries on, and the QR code still reads `http://192.168.1.20:3000`.

**Checking what ships.** `notch run prod` builds both images and runs them with the developer's `.env`. `notch run server/image` and `notch run web/image` build one image each, tagged with that project's Version (`track-arcade-server:1.1.0`).

**Releases.** When a release ([spec 0004](0004-notch-workspace-and-versioning.md)) includes `server` or `web`, the release workflow builds that project's image from its tag, as a check, between notch-action's `release` (drafts) and `publish`. A failed build keeps the GitHub releases as drafts. No image is pushed anywhere.

**Development is unchanged.** `notch run dev` still runs only the server, with Vite as middleware on `PORT` ([ADR 0010](../adr/0010-single-origin-development-server.md)). Caddy is not involved.

## Out of scope

- Publishing images to a registry, or attaching builds to releases.
- Separate origins, CORS, or a configurable server address in the web app.
- Running the built app without Docker (`npm start` goes away).
- Scaling the server to several instances. Rooms still live in one process's memory.
- Mac and Windows support beyond today's (host networking stays Linux-only).

## Contract

### Images

| Image                             | Dockerfile               | Build context | Contents                                                | Listens on                    |
|-----------------------------------|--------------------------|---------------|---------------------------------------------------------|-------------------------------|
| `track-arcade-server:<version>`   | `apps/server/Dockerfile` | repo root     | Node 22, production deps, `dist/apps/server/server.js`  | `${BIND_ADDRESS}:${SERVER_PORT}` |
| `track-arcade-web:<version>`      | `apps/web/Dockerfile`    | repo root     | Caddy 2, `apps/web/Caddyfile`, `dist/apps/web/` in `/srv` | `PORT`, or 80/443 with HTTPS |

`<version>` is the project's Version from its `notch.toml`, given by the `image` target. Compose builds the same Dockerfiles as `track-arcade-server:local` and `track-arcade-web:local`, because it can't read `notch.toml`.

Each build copies only its own project folder, `libs/contracts`, `package.json`, `package-lock.json` and the shared root configuration it needs (`tsconfig.base.json`), never the whole checkout. So a change elsewhere, a release commit of another project included, leaves its image unchanged. Both build stages run the bundlers directly (esbuild for the server, `vite build` for web), without notch. Both run as an unprivileged user.

### Web container routing (`apps/web/Caddyfile`)

| Request                              | Answer                                                   |
|--------------------------------------|----------------------------------------------------------|
| `/api/*`, `/socket.io/*`             | proxied to `127.0.0.1:${SERVER_PORT}` (WebSocket upgrades too) |
| an existing file under `/srv`        | that file                                                |
| any other path                       | `/srv/index.html`, status 200                            |

The site address is `:${PORT}` by default. The HTTPS overlay sets it to `PUBLIC_URL`.

### Environment (`.env.example`)

| Variable       | Read by        | Meaning                                                                                       |
|----------------|----------------|-----------------------------------------------------------------------------------------------|
| `PORT`         | server, web    | The public port: Caddy's in Compose, and the server's own in dev. The join address uses it. Default 3000. |
| `SERVER_PORT`  | server, web    | **New.** The port the server listens on. When empty, the server listens on `PORT` (dev). Compose sets it to 3001 when unset. |
| `BIND_ADDRESS` | server         | Where the server listens. Compose always sets `127.0.0.1`.                                     |
| `PUBLIC_URL`   | server, web    | Join address, and with the HTTPS overlay Caddy's site address.                                |
| others         | server         | Unchanged.                                                                                    |

### Server changes

- `AppConfig` gains `serverPort` (`SERVER_PORT`, else `PORT`, else 3000) and loses `webDist`. `defaultWebDist()` and `serveWebClient()` are removed.
- The join address keeps using `port` (`PORT`), not `serverPort`.
- In production, a request outside `/api` and `/socket.io` gets the server's 404. In dev, the Vite middleware answers it, as today.

### Compose

- `compose.yaml`: services `server` and `web`, both `network_mode: host`, `env_file: .env`, `restart: unless-stopped`, each `build` naming its Dockerfile with the repo root as context and `image: track-arcade-<project>:local`. `server` gets `BIND_ADDRESS=127.0.0.1` and `SERVER_PORT=${SERVER_PORT:-3001}`, and `web` the same `SERVER_PORT`.
- `compose.https.yaml`: sets the web container's site address to `PUBLIC_URL`, and adds the `caddy_data` and `caddy_config` volumes. It adds no service.
- The root `Dockerfile` and `Caddyfile` are removed.

### Targets (adding to spec 0004)

| Target   | In             | Does                                                        |
|----------|----------------|-------------------------------------------------------------|
| `image`  | `server`       | `docker build -f Dockerfile -t track-arcade-server:<version> ../..` |
| `image`  | `web`          | the same for `track-arcade-web:<version>`                   |
| `prod`   | `track-arcade` | `docker compose up --build`                                 |

## Decisions

- **Two images on one origin, Caddy in the web image**, so an update to one part leaves the other running, and each image can carry its own project's Version ([ADR 0014](../adr/0014-separate-server-and-web-images-on-one-origin.md), superseding [ADR 0008](../adr/0008-single-origin-server-and-runtime-config.md) and [ADR 0009](../adr/0009-two-layer-docker-compose-deployment.md)). Each image carries its project's Version, and the browser keeps one origin for the Spotify redirect, `/api/config` and Socket.IO.
- **The server no longer serves files in production**, so there is a single production path. Dev keeps the Vite middleware (ADR 0010 stands).
- **`PORT` stays the address users see.** Existing `.env` files with `PORT=3000` keep working, and the QR code stays right. The server's port is the new variable.
- **Host networking stays for both containers**, so the server still detects the LAN address and Caddy reaches it on loopback.
- **Caddy handles TLS itself**, so the HTTPS overlay only changes the site address and adds volumes. That leaves one proxy on the HTTPS path, not two.
- **Compose tags images `local`, not with a Version.** Compose can't read `notch.toml`, and generating the compose file or wrapping `docker compose` would break the `git pull` and `docker compose up -d --build` update path of ADR 0009. The Version-tagged images come from the `image` targets and the release check.
- **Each image copies only what it builds from**, so that Docker's layer cache, and with it Compose, sees an image as unchanged when only another part changed.
- **Image builds don't use notch**, which keeps the images free of build tools and independent of `.notch-version`.
- **The `image` Targets run `scripts/build-image.sh <project>`.** notch doesn't put a Version into a command, so the script reads it from `notch project` and runs the `docker build` from the Contract.
- **Compose gives Caddy its site address as `SITE_ADDRESS`**: `:${PORT:-3000}` in `compose.yaml`, `${PUBLIC_URL}` in the HTTPS overlay, `:3000` as the image's default. Operators never set it, so it is not in `.env.example`.
- **Every path that matches no file gets `index.html`**, `/assets/…` included. A missing asset therefore comes back as HTML, never as JavaScript.
- **The server's `Host screen:` log line shows `PORT`**, the address people open, not `SERVER_PORT`.
- **A production 404 is Nest's default 404.**
- **The web container runs Caddy as a `caddy` user it creates**, which owns `/data` and `/config`. The base image's `caddy` binary may bind 80 and 443 without root.
- **`notch run prod` replaces `npm run prod`.** The npm script is removed, so the command lives in one place.
- **The release check is two jobs, `server-image` and `web-image`.** Each runs only when the release includes its project, and they replace the old `image` job for `track-arcade`. `publish` needs both and tolerates their being skipped.
- **CI's checks live in `scripts/smoke-test.sh`**, so they also run locally against Compose or `notch run dev`.
- **Assumption:** operators who upgrade run `docker compose up -d --build --remove-orphans`, so the old `app` service (and the overlay's `caddy`) is removed. The setup guide says so.

## Acceptance criteria

Images

- [ ] `notch run server/image` builds `track-arcade-server:<server version>`, and `notch run web/image` builds `track-arcade-web:<web version>`, each with the Version from its `notch.toml`.
- [ ] The server image does not contain `dist/apps/web`, and the web image contains no Node.js.
- [ ] After a commit that changes only files in `apps/web` (its `notch.toml` and `CHANGELOG.md` included), rebuilding the server image gives the same image ID. The same holds for web after a change only in `apps/server`.
- [ ] With both containers running and a Room open, a change only in `apps/web` followed by `docker compose up -d --build` recreates only `web`. The Room still exists afterwards, and its phones reconnect.
- [ ] Neither container runs as root.

Plain Compose (`docker compose up -d --build`, with `DEMO_MODE=true`)

- [ ] `GET http://127.0.0.1:3000/api/config` returns 200 with the client config, through Caddy.
- [ ] `GET http://127.0.0.1:3000/` and `GET http://127.0.0.1:3000/join/ABCD` both return the web app's `index.html` with status 200.
- [ ] `GET http://127.0.0.1:3000/assets/<a built file>` returns that file. `GET /assets/missing.js` does not return a JavaScript file.
- [ ] `GET http://127.0.0.1:3000/socket.io/?EIO=4&transport=polling` returns a Socket.IO handshake, and a browser host can create a demo Room and a phone can join it.
- [ ] The server is not reachable on the machine's network address at `SERVER_PORT`, only on `127.0.0.1`.
- [ ] With `PUBLIC_URL` empty, the join address in `/api/config` is `http://<detected address>:3000`. With `PUBLIC_URL=https://arcade.example.com`, it is that URL.
- [ ] With `SERVER_PORT=4001` in `.env`, both containers use 4001 and the app still works on port 3000.

HTTPS overlay

- [ ] `docker compose -f compose.yaml -f compose.https.yaml config` lists exactly the `server` and `web` services, with the certificate volumes on `web`.
- [ ] With the overlay, the web container's site address is `PUBLIC_URL`, and it does not serve plain HTTP on `PORT`. (Certificate issuance is _unverified_ in CI.)

Server

- [ ] With `SERVER_PORT` unset, the server listens on `PORT`. With both set, it listens on `SERVER_PORT` and builds the join address from `PORT`.
- [ ] A production server (no `WEB_DEV_SERVER`) answers `GET /` with 404 and `GET /api/config` with 200.
- [ ] `notch run dev` still serves the web app, the API and Socket.IO on http://127.0.0.1:3000 with live reload.

Workflows and docs

- [ ] CI builds both images, starts them with Compose, runs the checks above for `/api/config`, `/`, `/join/ABCD` and the Socket.IO handshake, prints both containers' logs, and removes them.
- [ ] A release that includes `server` runs a job that checks out `server@<version>` and runs `notch run server/image`, and likewise for `web`. A release without `server` or `web` skips that job, and `publish` still runs.
- [ ] `notch run prod` builds both images and starts them with the local `.env`.
- [ ] `docs/guides/server-setup.md` and `.env.example` describe the two containers, `SERVER_PORT` and the `--remove-orphans` upgrade step. ARCHITECTURE.md describes the server as API-only in production.
- [ ] ADR 0008 and ADR 0009 are marked superseded by ADR 0014.
