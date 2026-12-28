# Plan: Separate server and web images

- **Spec:** [0005](../specs/0005-separate-server-and-web-images.md)
- **Branch:** `feat/separate-server-and-web-images`
- **Status:** In progress

## Tree

```
core ─┬─► A. server: SERVER_PORT, API only ───┐
      ├─► B. server image ────────────────────┤
      ├─► C. web image (Caddy) ───────────────┤
      ├─► D. Compose and root targets ────────┼─► integration
      ├─► E. CI and release workflows ────────┤
      └─► F. docs and .env.example ───────────┘
```

Every task needs only the core. Each one is checked against the names below and fakes, so all six run at once.

## Core contract

The contract is mostly names that several tasks must spell the same way. Only two files carry it.

**Names (frozen):**

| Name                                   | Used by    | Meaning                                                                                       |
|----------------------------------------|------------|-----------------------------------------------------------------------------------------------|
| `PORT`                                 | A, C, D, F | Public port. Caddy's in Compose, the server's own in dev. Default 3000.                       |
| `SERVER_PORT`                          | A, C, D, F | The server's listening port. Empty means `PORT`. Compose sets `${SERVER_PORT:-3001}`.         |
| `BIND_ADDRESS`                         | A, D, F    | Where the server listens. Compose sets `127.0.0.1` on `server`.                               |
| `SITE_ADDRESS`                         | C, D       | Caddy's site address, read by `apps/web/Caddyfile` as `{$SITE_ADDRESS}`. Compose sets it to `:${PORT:-3000}`; the HTTPS overlay sets it to `${PUBLIC_URL}`. The image defaults it to `:3000`. Not in `.env.example`: operators never set it. |
| `apps/server/Dockerfile`, `apps/web/Dockerfile` | B, C, D, E | Built with the repo root as context.                                                  |
| `track-arcade-server`, `track-arcade-web` | B, C, D, E | Image names. Tag `local` from Compose, the project's Version from `image`.                  |
| Compose services `server`, `web`       | D, E, F    | Container names `track-arcade-server-1`/`-web-1` follow from the Compose project name.        |
| Volumes `caddy_data`, `caddy_config`   | C, D       | Mounted at Caddy's `/data` and `/config`.                                                      |
| Unprivileged users                     | B, C       | server: the `node` user of `node:22-slim`. web: a `caddy` user the Dockerfile creates, owning `/data` and `/config`. |

**Files:**

- `scripts/build-image.sh <project>`: builds `apps/<project>/Dockerfile` with the repo root as context and tags it `track-arcade-<project>:<version>`, reading the Version from `notch -f apps/<project>/notch.toml project` (the `version:` line). notch doesn't substitute a Version into a command, so the `image` Targets call this script. It works from any folder, and prints the tag it built.
- `.dockerignore` (root, shared by both builds): unchanged unless a build needs it. It already leaves out `node_modules`, `dist`, `.git`, `.env`.

- **Verify:** `bash scripts/build-image.sh server` reaches `docker build` with `-f apps/server/Dockerfile -t track-arcade-server:1.0.2` (fails only because the Dockerfile does not exist yet); `shellcheck scripts/build-image.sh` if available; `notch run lint` and `notch run test` still pass.
- [x] Done

## Tasks

### A. Server listens on SERVER_PORT and serves only the API

- **Needs:** core
- **Owns:** `apps/server/src/config/app-config.ts`, `apps/server/src/config/app-config.spec.ts`, `apps/server/src/main.ts`, `apps/server/src/main.spec.ts` (new), `apps/server/src/gateway/game.gateway.spec.ts`
- **Brief:** Follow the spec's _Server changes_. `AppConfig` gains `serverPort`: `SERVER_PORT`, else `PORT`, else 3000 (an empty or non-numeric `SERVER_PORT` counts as unset, like `PORT` today). Remove `webDist`, `defaultWebDist()` and `serveWebClient()` and their imports. `bootstrap()` listens on `config.serverPort` at `config.bindAddress`. `joinAddress()` keeps using `port`. The `Host screen:` log line keeps `port`, because that is the address people open. In production (`webDevServer` false) a path outside `/api` and `/socket.io` gets Nest's default 404; the Vite middleware path stays as it is. Tests first (`tdd` skill): `loadConfig` for `SERVER_PORT` unset, set, empty, and set with `PORT`; `joinAddress` builds from `PORT` when both are set; a `main.spec.ts` that starts `createApp(loadConfig({}), false)` on port 0 and checks `GET /` → 404, `GET /join/ABCD` → 404, `GET /api/config` → 200. Drop `webDist` from the gateway spec's config.
- **Verify:** `notch run server/test`, `notch run server/lint`
- [x] Done

### B. Server image

- **Needs:** core
- **Owns:** `apps/server/Dockerfile`, `apps/server/notch.toml`
- **Brief:** A two-stage `node:22-slim` Dockerfile, built from the repo root. Build stage: copy `package.json`, `package-lock.json`, `npm ci`, then copy only `tsconfig.base.json`, `apps/server` and `libs/contracts`, and run `node apps/server/esbuild.config.cjs`. Runtime stage: `NODE_ENV=production`, `npm ci --omit=dev && npm cache clean --force`, copy `dist/apps/server` from the build stage (never `dist/apps/web`), `USER node`, `CMD ["node", "--enable-source-maps", "dist/apps/server/server.js"]`. No `EXPOSE` of a fixed port is needed with host networking; if you add one, use 3001. Order the `COPY`s so a change outside those paths leaves every layer cached. Add `[targets.image]` to `apps/server/notch.toml`: description "Build the server's Docker image, tagged with its Version", command `bash ../../scripts/build-image.sh server`. Don't touch `[project.bundles]`.
- **Verify:** `notch run server/image` builds `track-arcade-server:<server version>`; `docker run --rm track-arcade-server:<v> sh -c 'id -u; test ! -e dist/apps/web'` prints a non-zero uid and exits 0; `docker run --rm -d --network host -e DEMO_MODE=true -e PORT=3999 track-arcade-server:<v>` answers `curl 127.0.0.1:3999/api/config` with 200 (before task A lands it still listens on `PORT`); touch a file in `apps/web`, rebuild, and `docker image inspect -f '{{.Id}}'` is unchanged.
- [x] Done

### C. Web image with Caddy

- **Needs:** core
- **Owns:** `apps/web/Dockerfile`, `apps/web/Caddyfile`, `apps/web/notch.toml`
- **Brief:** A two-stage Dockerfile, built from the repo root. Build stage on `node:22-slim`: copy `package.json`, `package-lock.json`, `npm ci`, then copy only `tsconfig.base.json`, `apps/web` and `libs/contracts`, and run `npx vite build --config apps/web/vite.config.mts`. Runtime stage on `caddy:2-alpine` (no Node.js): copy `apps/web/Caddyfile` to `/etc/caddy/Caddyfile` and `dist/apps/web` to `/srv`; set `ENV SITE_ADDRESS=:3000 SERVER_PORT=3001`; create an unprivileged `caddy` user that owns `/data` and `/config`, and run as it. The base image's `caddy` binary has `cap_net_bind_service`, so the user can bind 80 and 443 for the HTTPS overlay; check it still does. The Caddyfile has one site, `{$SITE_ADDRESS}`, implementing the spec's routing table: `reverse_proxy` `/api/*` and `/socket.io/*` to `127.0.0.1:{$SERVER_PORT}` (WebSocket upgrades are automatic); `root * /srv`, `try_files {path} /index.html`, `file_server`. A missing `/assets/missing.js` gets `index.html` as `text/html`, like any other path, so it never comes back as JavaScript. Add `[targets.image]` to `apps/web/notch.toml` with command `bash ../../scripts/build-image.sh web`. Don't touch `[project.bundles]` or `[project.uses]`.
- **Verify:** `notch run web/image` builds `track-arcade-web:<web version>`; `docker run --rm --entrypoint sh track-arcade-web:<v> -c 'id -u; ! command -v node'` prints a non-zero uid; with a fake upstream on 3001 (`python3 -m http.server 3001` in a folder holding `api/config`), `docker run -d --network host -e SITE_ADDRESS=:3998 track-arcade-web:<v>` answers `/`, `/join/ABCD` with `index.html` and 200, `/assets/<built file>` with that file, `/assets/missing.js` with `text/html`, and `/api/config` with the fake's answer; touch a file in `apps/server`, rebuild, and the image ID is unchanged.
- [x] Done

### D. Compose and the root targets

- **Needs:** core
- **Owns:** `compose.yaml`, `compose.https.yaml`, `Dockerfile` (delete), `Caddyfile` (delete), `notch.toml` (root), `package.json`
- **Brief:** Follow the spec's _Compose_. `compose.yaml`: services `server` and `web`, both `network_mode: host`, `env_file: .env`, `restart: unless-stopped`, `build: { context: ., dockerfile: apps/<project>/Dockerfile }`, `image: track-arcade-<project>:local`. `server.environment`: `BIND_ADDRESS: 127.0.0.1`, `SERVER_PORT: ${SERVER_PORT:-3001}`. `web.environment`: `SERVER_PORT: ${SERVER_PORT:-3001}`, `SITE_ADDRESS: ':${PORT:-3000}'`. Keep the comments explaining host networking. `compose.https.yaml`: only overrides `web.environment.SITE_ADDRESS: ${PUBLIC_URL}`, mounts `caddy_data:/data` and `caddy_config:/config`, and declares both volumes. No new service. Delete the root `Dockerfile` and `Caddyfile`. Root `notch.toml` gains `[targets.prod]` ("Build both images and run them with .env", `docker compose up --build`). Remove the `prod` npm script from `package.json` (`notch run prod` replaces it); leave everything else in it alone, and don't touch `package-lock.json`.
- **Verify:** `docker compose config --services` prints `server` and `web`; `docker compose -f compose.yaml -f compose.https.yaml config` lists the same two, with `SITE_ADDRESS` set to `PUBLIC_URL` and both volumes on `web`; `notch workspace` lists `prod`; `notch run lint` passes (Prettier formats YAML).
- [x] Done

### E. CI and release workflows

- **Needs:** core
- **Owns:** `.github/workflows/ci.yml`, `.github/workflows/release.yml`, `scripts/smoke-test.sh` (new)
- **Brief:** `scripts/smoke-test.sh [base-url]` (default `http://127.0.0.1:3000`) waits up to 60 s for `/api/config`, then checks: `/api/config` 200; `/` and `/join/ABCD` 200 with `<div id="root">` (or another marker of the built `index.html`); `/socket.io/?EIO=4&transport=polling` 200 with a body starting `0{`. It exits non-zero on the first failure and says which. In `ci.yml`, replace `docker-image` with a `compose` job: write `.env` from `.env.example` with `DEMO_MODE=true`, `docker compose up -d --build`, run the script, then (always) `docker compose logs` and `docker compose down`. In `release.yml`, replace the `image` job with `server-image` and `web-image`. Each runs only when the release's `projects` output includes that project (`contains(fromJSON(needs.release.outputs.projects).*.name, 'server')`), checks out that project's tag, installs Node and notch as `ci.yml` does, and runs `notch run <project>/image`. `publish` needs `release`, `server-image` and `web-image` and keeps its `!failure() && !cancelled()` condition, so skipped jobs don't block it and a failed one keeps the drafts. Update the workflow's header comment.
- **Verify:** `actionlint .github/workflows/*.yml`; `bash -n scripts/smoke-test.sh`; `scripts/smoke-test.sh` against `notch run dev` with `DEMO_MODE=true` passes (dev serves the same paths).
- [x] Done

### F. Docs and `.env.example`

- **Needs:** core
- **Owns:** `.env.example`, `docs/guides/server-setup.md`, `ARCHITECTURE.md`, `README.md`, `AGENTS.md`
- **Brief:** Describe the result of the spec, using the core's names. `.env.example`: `PORT` is the public port (Caddy's in Compose, the server's in dev); a new empty `SERVER_PORT` with its meaning and Compose's 3001; `BIND_ADDRESS` is set to `127.0.0.1` by Compose. `server-setup.md`: two containers on one address, the variable table with `SERVER_PORT`, the HTTPS overlay as Caddy in the web container serving `PUBLIC_URL`, the upgrade step `docker compose up -d --build --remove-orphans` (with a note that it removes the old `app` and `caddy` services), that a web-only update leaves games running, and `notch run prod`, `notch run server/image`, `notch run web/image` in place of `npm run prod`. `ARCHITECTURE.md`: the server is API and Socket.IO only in production; the web image is Caddy with the build; update the deployment, commands, CI and release lines and drop the `defaultWebDist()` gotcha. `README.md`: the server no longer serves the web app; the web project ships a Caddy image. `AGENTS.md`: the _Branches_ release paragraph says CI builds the server and web images from their tags when those are released. Leave ADRs and specs alone (ADR 0008 and 0009 are already superseded).
- **Verify:** `npx prettier --check` on the owned files; `grep -rn 'npm run prod\|webDist\|serves the web app' README.md ARCHITECTURE.md docs/guides AGENTS.md` finds nothing stale.
- [x] Done

## Integration

- **Wires:** nothing new: the tasks meet only through the core's names. Remove any stray containers from earlier checks first. Mark spec 0005 `Implemented` in the spec and in `docs/specs/README.md` once every check passes.
- **Verify** (from the repo root, `.env` with `DEMO_MODE=true` and `PUBLIC_URL` empty unless noted):
  - Images: `notch run server/image` and `notch run web/image` print `track-arcade-server:<server version>` and `track-arcade-web:<web version>`, matching `notch workspace`. `docker run --rm --entrypoint sh` on each: `id -u` is non-zero; the server image has no `dist/apps/web`; the web image has no `node`.
  - Cache: note both image IDs; commit a change to `apps/web/CHANGELOG.md` and `apps/web/notch.toml` on a scratch commit, rebuild the server image, compare IDs; the reverse for web with `apps/server`. Drop the scratch commits afterwards.
  - `notch run lint` and `notch run test` pass.
  - `docker compose up -d --build`, then `scripts/smoke-test.sh` passes (covers `/api/config`, `/`, `/join/ABCD`, Socket.IO handshake). `curl -s -o /dev/null -w '%{http_code}' 127.0.0.1:3000/assets/<built file>` is 200 with that file; `/assets/missing.js` comes back as `text/html`, not JavaScript.
  - `curl` the server on `<LAN address>:3001` fails; on `127.0.0.1:3001` it answers.
  - `/api/config`'s join address is `http://<LAN address>:3000`; with `PUBLIC_URL=https://arcade.example.com` and `docker compose up -d`, it is that URL.
  - `SERVER_PORT=4001` in `.env`, `docker compose up -d`: `ss -ltnp` shows the server on `127.0.0.1:4001`, and the smoke test still passes on port 3000.
  - Browser walk (`browser` skill) on http://127.0.0.1:3000: choose **Host a game**, create a demo Room, and see its Room code and QR code; open `/join/<code>` in a second tab, join as a Player, and see the Player in the host's lobby. Then change a comment in `apps/web/src`, `docker compose up -d --build`: Compose recreates only `web` (`docker compose ps` shows `server`'s uptime unchanged), the host tab still shows the same Room, and the Player tab reconnects.
  - HTTPS: `PUBLIC_URL=https://arcade.example.com docker compose -f compose.yaml -f compose.https.yaml config` lists exactly `server` and `web`, with `caddy_data` and `caddy_config` on `web` and `SITE_ADDRESS=https://arcade.example.com`. Starting it with `PUBLIC_URL=https://localhost`, Caddy listens on 443 (internal certificate) and nothing answers plain HTTP on 3000. Certificate issuance stays _unverified_.
  - Server: covered by task A's tests (`SERVER_PORT` and 404 in production).
  - `notch run dev` still serves the app, API and Socket.IO on 127.0.0.1:3000 with live reload: run `scripts/smoke-test.sh` against it and edit a component to see the hot reload.
  - `notch run prod` builds both images and starts them with `.env`.
  - Release workflow: `actionlint` passes; read the `if:` conditions against a `projects` output with only `contracts` (both image jobs skipped, `publish` runs) and one with `web` (only `web-image`).
  - Finally `docker compose down --remove-orphans`.
- [x] Done

## Deviations

- **Core:** the spec's Targets table has the `image` Target run `docker build` directly; the plan's `scripts/build-image.sh` does it instead, because notch can't put a Version into a command. The script accepts only `server` or `web`. Move into the spec's Decisions at close-out.
- **C:** the Caddyfile has a global `{ admin off }`: with host networking Caddy's admin API on localhost:2019 would be open to every process on the host, and nothing reloads the config at runtime.
- **D:** `prod` was the only npm script, so the whole `scripts` block left `package.json`.
- **E:** the smoke test also requires `/api/config` to answer JSON (first byte `{`), because Vite's dev fallback answers any path with `index.html` and 200. `ci.yml` writes `.env` by replacing `.env.example`'s `DEMO_MODE=` line.
- **Integration:** no wiring fixes. The browser walk's web-only change was a code line, not a comment, because minification drops comments. `scripts/smoke-test.sh` has no `-k`, so it can't run against the HTTPS overlay's internal certificate; those paths were checked by hand.
