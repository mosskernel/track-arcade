# 0004. notch Workspace and versioning

- **Status:** Implemented
- **Date:** 2026-12-27

## Problem

Nx runs every task in this repository, and it is heavy for what we use. Ten `@nx/*` packages, `nx.json` and three `project.json` files run a handful of commands. CI never used Nx's caching or `nx affected`. The ESLint, Jest and Babel setups lean on Nx presets, so the toolchain can't be read without knowing Nx.

Releases version the whole repository as one number with `nx release`. That number can't say which parts changed: a fix to the phone controller and a change to the game server's protocol both just become "1.0.3".

The maintainer builds [notch](https://github.com/twanman1412/notch-cli), a project-agnostic project manager with Workspaces, a Version per Project, and relationships between Projects (`bundles`, `uses`). It has never run a real multi-project repository. Track Arcade should be that repository: contributors run targets with notch, each part has its own Version, and the product's Version follows from its parts.

## Behaviour

**Running targets.** A contributor clones the repository and runs `make dev-setup`. It installs the pinned notch, runs `npm ci` and writes `.env`. From then on, everything is a notch Target, run from anywhere in the repository:

```console
$ notch run dev            # server + web app on http://127.0.0.1:3000, live reload
$ notch run lint           # ESLint and tsc in every project, then prettier --check .
$ notch run test           # Jest in server, web and contracts
$ notch run web/test       # one project's tests, from any folder
$ cd apps/server && notch run test -- -t Room   # the server's tests matching "Room"
$ notch workspace          # the four projects, their targets and relationships
```

Inside `apps/web`, a plain name such as `notch run test` means that project's target. At the root it means the repository-wide target, which depends on all three.

**Four Versions that follow each other.** Each project has its own Version, `CHANGELOG.md` and tags:

| Project        | Folder           | Tags                  | Relationships                          |
|----------------|------------------|-----------------------|----------------------------------------|
| `track-arcade` | `.`              | `v1.1.0` (as today)   | bundles `server` and `web`             |
| `server`       | `apps/server`    | `server@1.1.0`        | bundles `contracts`                    |
| `web`          | `apps/web`       | `web@1.1.0`           | bundles `contracts`, uses `server` 1   |
| `contracts`    | `libs/contracts` | `contracts@1.1.0`     |                                        |

A project's own commits bump it as before. **Bundles** also bump it: a new Version of a project it bundles raises it at least as much, through the chain `contracts → server/web → track-arcade`. **Uses** never bump anything. When `server` gets a new major Version, every release run warns that `web` still declares `server = "1"`, until someone confirms that web works with it and changes the declaration.

`track-arcade` is the product. Its Version is what operators and the root `CHANGELOG.md` talk about, and it carries on from `v1.0.2`.

> Ana merges `fix(web): keep the QR code visible on small screens` into `develop`. CI opens _chore(release): 2 projects_, with web 1.0.2 → 1.0.3 and track-arcade 1.0.2 → 1.0.3. The server and contracts are left alone.
>
> Sam then merges `feat(contracts): add a Room code length limit`. The same pull request becomes _chore(release): 4 projects_: contracts goes to 1.1.0, server to 1.1.0 and web to 1.1.0, because both bundle contracts, and so does track-arcade.
>
> Later Lea merges `feat(server)!: rename the player:guess event`. The release raises server to 2.0.0 and track-arcade to 2.0.0, and the pull request opens with a warning: _web uses server 1, but server is at 2.0.0_. Lea updates the web app, sets `server = "2"` in `apps/web/notch.toml`, and the warning is gone.

**Release pull request.** The release workflows are the reusable actions of [notch-action](https://github.com/twanman1412/notch-action) (`v1`), not scripts of our own. On each push to `develop`, `release-pr` runs `notch version --all` on `release/next` and opens or updates one pull request into `master`. The pull request has a table of the new Versions, each project's changelog section, and notch's warnings at the top.

**Release.** The release pull request is merged with a merge commit, as today. `release` then tags each released project (`v1.0.3`, `web@1.0.3`, …) and creates a draft GitHub release for each tag. Our own jobs then build the images of the released apps ([spec 0005](0005-separate-server-and-web-images.md)). Finally, `publish` publishes the drafts and merges `master` back into `develop`. If a build fails, every release stays a draft, and rerunning the failed jobs finishes the release.

**Nothing to release.** When no project has a releasable commit or a raised bundle, `release-pr` changes nothing, closes an open release pull request with a comment because it is out of date, and succeeds.

## Out of scope

- Building and running separate server and web images. That is [spec 0005](0005-separate-server-and-web-images.md).
- Caching, running targets in parallel, and running only the projects a change affects.
- Forcing a bump by hand. The release workflow's manual `bump` input goes, because notch has no forced bump.
- Refusing a release while a `uses` warning is open. It stays a warning.
- A single GitHub release for the product that gathers every part. notch-action makes one release per tag and marks none as the latest.
- Changing notch-action itself. Its release commit, pull request and release formats are its own (notch-action spec 0001).
- Rewriting the existing root `CHANGELOG.md` or the `v1.0.0`–`v1.0.2` tags.
- Publishing `contracts` as a package. Its Version is a record, and what server and web bundle.
- Changing the `setup-project` skill's conventions outside this repository.

## Contract

### Workspace file: `notch-workspace.toml`

```toml
[workspace]
members = [".", "apps/server", "apps/web", "libs/contracts"]
```

### Project files

Every project starts at `1.0.2`, and so does every recorded Version in `bundles`.

```toml
# notch.toml
[project]
name = "track-arcade"
version = "1.0.2"            # tag pattern: the default, v{version}

[project.bundles]
server = "1.0.2"
web = "1.0.2"
```

```toml
# apps/server/notch.toml
[project]
name = "server"
version = "1.0.2"
tag = "server@{version}"

[project.bundles]
contracts = "1.0.2"
```

```toml
# apps/web/notch.toml
[project]
name = "web"
version = "1.0.2"
tag = "web@{version}"

[project.bundles]
contracts = "1.0.2"

[project.uses]
server = "1"
```

```toml
# libs/contracts/notch.toml
[project]
name = "contracts"
version = "1.0.2"
tag = "contracts@{version}"
```

The tags `server@1.0.2`, `web@1.0.2` and `contracts@1.0.2` point at the commit of `v1.0.2`, so only later commits count.

### Targets

Each Target has a `description`, so `notch workspace` and `notch project` explain it.

| Target   | In                   | Does                                                                                                    |
|----------|----------------------|---------------------------------------------------------------------------------------------------------|
| `build`  | `server`             | bundles the server into `dist/apps/server/server.js` (esbuild, unchanged)                                |
| `build`  | `web`                | `vite build` into `dist/apps/web/`                                                                      |
| `test`   | each Member but root | Jest with that project's `jest.config.cts`                                                             |
| `lint`   | each Member but root | ESLint on the project, then `tsc --noEmit` for each of its tsconfigs                                   |
| `build`  | `track-arcade`       | depends on `server/build`, `web/build`                                                                  |
| `test`   | `track-arcade`       | depends on `contracts/test`, `server/test`, `web/test`                                                  |
| `lint`   | `track-arcade`       | depends on the three `lint` targets, then `prettier --check .`                                          |
| `format` | `track-arcade`       | `prettier --write .`                                                                                    |
| `dev`    | `track-arcade`       | builds the server, then runs the esbuild watcher and the server (with Vite middleware) together in one Step; Ctrl-C stops both |
| `clean`  | `track-arcade`       | removes `dist/`, `coverage/` and tool caches                                                            |

Target arguments (`-- <arg>...`) reach the last Step, so `server/test -- -t Room` filters Jest. `bundles` and `uses` change no Run order. A target that needs another project built first still says so in `depends_on`.

### notch itself

- **`.notch-version`**, at the root, holds the notch Version to install, `0.2.0`: the first release with Workspaces, per-project tags, `bundles`/`uses` (notch-cli specs 0007–0009) and `notch version --json` (spec 0010), which notch-action needs.
- **`scripts/install-notch.sh`** installs that Version from the notch-cli GitHub releases, after checking its `.sha256`. It installs into `$NOTCH_INSTALL_DIR`, which defaults to `~/.local/bin`, and exits 1 with one line on stderr on any failure.
- **`Makefile`** has only `dev-setup`: install notch (and warn when its folder is not on the `PATH`), `npm ci`, then write `.env` from `.env.example` with `DEMO_MODE=true` unless `.env` exists.

### package.json

`"private": true`, with no `version` field, no Nx scripts and no `nx` block. The packages `nx` and `@nx/*`, and any devDependency only Nx needed, are removed. Plain replacements are added where needed (ESLint configs, a Babel or ts-jest setup for the web tests).

### Removed files

`nx.json`, every `project.json`, `jest.preset.js`, the root `jest.config.ts`, the `.nx/` entries in `.gitignore`/`.prettierignore`, and `NX_NO_CLOUD` in the workflows.

### Release workflows

Both use `twanman1412/notch-action/<action>@v1` with `token: ${{ secrets.RELEASE_TOKEN }}` and the default branches (`develop`, `master`, `release/next`). They have no `actions/checkout` of their own, except where noted.

- **`.github/workflows/release-pr.yml`**, on push to `develop`: one job. It first reads `.notch-version` (a sparse checkout of that file), then runs `release-pr` with `notch-version` set to it. There is no `workflow_dispatch` and no `bump` input.
- **`.github/workflows/release.yml`**, when a pull request from `release/next` into `master` is merged:
  1. `release`, with `draft: true`, exposing its `projects` output.
  2. The image jobs of [spec 0005](0005-separate-server-and-web-images.md). Each runs only when `projects` contains its project, and checks out that project's `tag`.
  3. `publish`, with `projects`, after the image jobs. It runs when none of them failed or was cancelled, also when they were skipped (`if: ${{ !failure() && !cancelled() && needs.release.result == 'success' }}`).

What the actions produce, from notch-action's spec, for reference in the criteria below:

- **Release commit and pull request title:** `chore(release): <n> projects` (`chore(release): <tag>` for one), with a list of tags and a `Notch-Release:` trailer.
- **Pull request body:** a `Project | Version` table, then a `## <name> <version>` section per project, with notch's warnings first under `> [!WARNING]`.
- **On merge:** a Version tag and a GitHub release per released project, none marked as the latest.

## Decisions

- **A Workspace with a Version per project, linked by `bundles` and `uses`**, so the product Version follows from its parts and notch's Workspace versioning gets exercised on a real repository ([ADR 0013](../adr/0013-notch-workspace-with-a-version-per-project.md), superseding [ADR 0002](../adr/0002-nx-monorepo-structure.md)).
- **server and web bundle contracts**, because esbuild and Vite inline its source, so a contracts change changes what they ship.
- **web uses server, major 1.** The web app talks to the server over Socket.IO and `/api`, and a breaking server release should be noticed, not bump web. Most protocol changes happen in contracts and already reach both through `bundles`. `uses` catches a breaking change made in the server alone.
- **track-arcade bundles server and web.** It is the product operators run, so any change to either part is a new product Version. It also tests a two-step chain from contracts.
- **The root is a Member**, because only Members can use the Workspace (depend on `server/test`, bundle `server`). The release runs `notch version --all`.
- **The release workflows are notch-action's**, so the version, tag and release logic is shared with the maintainer's other notch repositories and tested there. The workflows here only wire it up and add the image builds.
- **The draft flow**, so a release whose image fails to build is not published, and a rerun finishes it.
- **A GitHub release per project**, as notch-action makes them. The product's release `v<version>` lists the bundled Versions, and each part's release has its own changes.
- **The product keeps `v{version}` tags and the root `CHANGELOG.md`**, so its history carries on from v1.0.2. Its changelog now lists the bundled Versions of the release, and its own commits (docs, CI) when they are releasable.
- **Root targets depend on member targets**, so `notch run test` at the root tests everything, and a project's own `test` stays fast.
- **Nx goes completely**, including its ESLint, Jest and Babel presets. Keeping them would keep `nx` installed.
- **`@nx/enforce-module-boundaries` gives way to an ESLint `no-restricted-imports` rule.** It forbids relative imports into another project and deep imports of `@track-arcade/contracts`. The current constraints allow everything else (`*` → `*`), so this keeps what they enforce.
- **CSS-module and image typings come from `vite/client`**, which the web tsconfig already includes. The `@nx/react` typings go.
- **The Makefile only does `dev-setup`**, as in notch-cli. Docs, CI and AGENTS.md name `notch run <target>`.
- **The Version lives only in `notch.toml`.** `package.json` loses its `version`, and anything that read it reads the relevant project's `notch.toml`.
- **Each project starts at 1.0.2** with tags on the `v1.0.2` commit, so the numbers carry on and history isn't counted twice.
- **One release pull request for all projects**, keeping today's `release/next` flow, the merge commit into `master` and the merge back into `develop`.
- **notch-action is pinned to `v1`**, its major tag, and notch to `.notch-version`, which `release-pr` installs, so the release runs the same notch as CI and contributors.
- **notch is pinned** in `.notch-version`, so every machine and CI run the same notch, and a notch upgrade is a reviewed change.
- **Changelogs change format.** notch writes sections without emoji headings or links. The Nx-written history in the root `CHANGELOG.md` stays as it is, below the new sections.
- **Assumption:** the `RELEASE_TOKEN` secret stays as it is today: it may write contents and pull requests and push to `develop`.
- **Assumption:** the Docker build runs the bundlers directly, not through notch, so the images don't need notch installed (see spec 0005).
- **Reading, aggregate targets:** notch requires a `command`, so the root `build` and `test`, which only depend on member targets, run the no-op Step `true`.
- **Reading, `lint`'s tsconfigs:** server and web check `tsconfig.app.json` and `tsconfig.spec.json`, contracts `tsconfig.lib.json` and `tsconfig.spec.json`. ESLint and `tsc` run through `npx` in the project's folder.
- **Reading, `dev`:** its one Step is `bash scripts/dev.sh`, which starts the esbuild watcher and the server in the background. On Ctrl-C it stops both and then ends itself by SIGINT, because notch exits 130 only for a Step ended by the interrupt.
- **Reading, the installer's Version:** `scripts/install-notch.sh` takes `$NOTCH_VERSION` when it is set and `.notch-version` otherwise, so CI and the criterion about a missing release can choose one. It is based on notch-cli's own installer.
- **Reading, the web tests** move from Babel with `@nx/react/babel` to `ts-jest` with `tsconfig.spec.json`, as server and contracts already use, so no Babel presets are added. Each Jest config maps `@track-arcade/contracts` itself, which the Nx resolver did before.
- **Reading, the ESLint rules** stay the ones Nx's presets applied, now configured from `@eslint/js`, `typescript-eslint`, `eslint-config-prettier` and, for web, the React, hooks, a11y and import plugins directly. `globals` becomes a direct devDependency.
- **Reading, `package.json` scripts:** only `prod` (`docker compose up --build`) stays, until spec 0005 replaces it with `notch run prod`. `start` goes with Nx.
- **Reading, CI** installs notch with `scripts/install-notch.sh` and puts its folder on the `PATH`, as contributors do.
- **Until spec 0005, one image job.** Agreed with the maintainer: `release.yml` has a single image job between `release` and `publish`. It runs when `projects` contains `track-arcade` and builds the root `Dockerfile` from that tag, as `make release` did. The Dockerfile's build stage runs esbuild and `vite build` directly instead of `npm run build`. Spec 0005 replaces both with its two images.
- **The Nx criterion excludes `docs/specs/` and `docs/plans/`**, agreed with the maintainer, since this spec itself names Nx. `ROADMAP.md` is rewritten so it no longer mentions Nx.
- **Reading, the release workflow criteria** that need a push to `develop` or a release merge are checked after this change is merged, on the first release. Before that the workflows are checked statically.
- **Found in implementation, workflow permissions:** `release-pr.yml` and `release.yml` give `GITHUB_TOKEN` only `contents: read`. notch-action does every write with `RELEASE_TOKEN`, as its README shows.
- **Found in implementation, module boundaries:** besides relative imports through `apps/` or `libs/` and deep `@track-arcade/contracts/*` imports, `no-restricted-imports` also forbids a relative import into a sibling project's `src` (`../../server/src/…`). Nx's `no-restricted-globals` list for web (from `confusing-browser-globals`, which left with Nx) is inlined in `apps/web/eslint.config.mjs`.
- **Found in implementation, `dev` waits for the first server build.** `esbuild.config.cjs` empties `dist/apps/server` when it starts, and `node --watch-path` started at the same moment keeps watching the deleted folder, so the server reloaded only once (as it likely did under Nx). `scripts/dev.sh` starts the server once a fresh `server.js` exists.
- **Found in implementation, the first release is 1.1.0 for all four projects:** `develop` holds three unreleased `feat` commits since `v1.0.2` (#13, #15, #16). The migration commits alone release nothing. The web-only criterion (`chore(release): 2 projects`) is checked on a later web-only release.

## Acceptance criteria

Tooling

- [x] After a fresh clone, `make dev-setup` installs the notch Version in `.notch-version` into `~/.local/bin`, runs `npm ci` and writes `.env` with `DEMO_MODE=true`. A second run leaves an existing `.env` untouched.
- [x] `make dev-setup` warns when the install folder is not on the `PATH`. With `NOTCH_INSTALL_DIR` set, it installs there.
- [x] `scripts/install-notch.sh` with a Version that has no release exits 1 with one line on stderr, and leaves an installed notch as it was.
- [x] `notch workspace` at the root lists `track-arcade`, `server`, `web` and `contracts` with their Versions, targets and relationships (`bundles server 1.0.2, web 1.0.2`; `bundles contracts 1.0.2; uses server 1`), and exits 0.
- [x] `notch run build` produces `dist/apps/server/server.js` and `dist/apps/web/index.html`.
- [x] `notch run test` runs the Jest suites of all three projects, as many tests as before the migration, all passing.
- [x] `notch run web/test` from `apps/server` runs only the web tests.
- [x] `notch run server/test -- -t Room` runs only the server tests whose name matches `Room`.
- [x] `notch run lint` passes on the migrated code. It fails when a file breaks Prettier, an ESLint rule, or a type check in any project.
- [x] A relative import from `apps/web` into `libs/contracts/src`, or a deep import of `@track-arcade/contracts/...`, fails `notch run lint`.
- [x] `notch run dev` serves the web app, the API and Socket.IO on http://127.0.0.1:3000. A change to a server file restarts the server, a change to a web file hot-reloads, and one Ctrl-C stops both processes, with notch exiting 130.
- [x] `notch run format` rewrites a misformatted file. `notch run clean` removes `dist/` and `coverage/`.
- [x] `nx.json`, `project.json`, `jest.preset.js` and the root `jest.config.ts` no longer exist, and `npm ls nx` reports no `nx` package. No file outside `CHANGELOG.md`, the ADRs, `docs/designs/`, `docs/specs/` and `docs/plans/` mentions Nx.
- [x] `package.json` has `"private": true` and no `version`.
- [x] `make` has no target besides `dev-setup` (and the default help, if kept).

Versioning (each checked with `notch version --all --dry-run` from the tags at 1.0.2)

- [x] The tags `server@1.0.2`, `web@1.0.2` and `contracts@1.0.2` exist on the `v1.0.2` commit, on `origin`.
- [x] With only a `fix(web): …` commit, it reports web 1.0.2 → 1.0.3 and track-arcade 1.0.2 → 1.0.3, and nothing to release for server and contracts.
- [x] With only a `fix(contracts): …` commit, it reports contracts, server, web and track-arcade all 1.0.2 → 1.0.3.
- [x] With only a `feat(contracts): …` commit, all four go to 1.1.0.
- [x] With only a `feat(server)!: …` commit, server and track-arcade go to 2.0.0, web and contracts stay, and stderr warns `web uses server 1, but server is at 2.0.0`. With `server = "2"` in `apps/web/notch.toml`, the warning is gone.
- [x] With only a `docs: …` commit to root files, it reports nothing to release and exits 4. A `fix: …` commit to root files only (for example `compose.yaml`) bumps track-arcade alone.
- [x] After a real `notch version --all`, the recorded Versions in `[project.bundles]` match the new Versions, and `apps/web/notch.toml` still says `server = "1"`.

Release workflows

- [x] `release-pr.yml` and `release.yml` use `twanman1412/notch-action/release-pr@v1`, `release@v1` and `publish@v1`, and hold no versioning, tagging or changelog scripts of their own. `release-pr.yml` has no manual `bump` input.
- [ ] The `release-pr` run installs the notch Version in `.notch-version` (its log shows it).
- [ ] A push to `develop` with a releasable change in `web` only force-pushes `release/next` with one commit, `chore(release): 2 projects`. That commit changes only `notch.toml`, `CHANGELOG.md`, `apps/web/notch.toml` and `apps/web/CHANGELOG.md`. The pull request into `master` has that title, and its table lists track-arcade 1.0.2 → 1.0.3 and web 1.0.2 → 1.0.3.
- [ ] A later push with a contracts `feat` updates the same pull request to `chore(release): 4 projects`, with all four at 1.1.0.
- [ ] A push whose release raises `server` to a new major Version shows the `uses` warning at the top of the pull request body.
- [ ] A push to `develop` with nothing releasable succeeds, leaves `release/next` alone, and closes an open release pull request with a comment.
- [ ] Merging the release pull request creates the tags of the released projects only, with a draft GitHub release each. After the image jobs (spec 0005) succeed or are skipped, `publish` publishes all of them and merges `master` into `develop`.
- [ ] When an image job fails, every GitHub release of that merge stays a draft and `develop` is not merged. Rerunning the failed jobs, once they pass, publishes them and merges.
- [ ] CI installs notch from `.notch-version` and runs `notch run lint`, `notch run build` and `notch run test` on every push and pull request.

Documentation

- [x] AGENTS.md, README.md, ARCHITECTURE.md and `docs/guides/server-setup.md` describe `make dev-setup`, the notch targets and the four Versions in place of the Make and Nx commands. AGENTS.md says when to change `[project.uses]`.
- [x] ADR 0002 is marked superseded by ADR 0013.
