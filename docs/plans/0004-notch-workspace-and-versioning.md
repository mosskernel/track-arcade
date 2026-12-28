# Plan: notch Workspace and versioning

- **Spec:** [0004](../specs/0004-notch-workspace-and-versioning.md)
- **Branch:** `feat/notch-workspace`
- **Status:** In progress

## Tree

```
       ┌─► A  ESLint configs ─────────────┐
       ├─► B  Jest configs ───────────────┤
core ──┼─► C  notch install and Makefile ─┤
       ├─► D  dev script ─────────────────┼─► integration
       ├─► E  CI, release workflows, Dockerfile ┤
       └─► F  documentation ──────────────┘
```

Every task needs only the core. They can all run at the same time.

Baseline before the migration (Nx, 2026-12-28): contracts 1 suite / 50 tests, server 8 suites / 214 tests, web 15 suites / 182 tests.

## Core contract

The Workspace, every Target and the final dependency set. After the core, Nx is gone: `build` works, while `lint` and `test` fail until tasks A and B land.

- **Files:**
  - `notch-workspace.toml`, `notch.toml`, `apps/server/notch.toml`, `apps/web/notch.toml`, `libs/contracts/notch.toml`, as in the spec's Contract (names, Versions `1.0.2`, tags, `bundles`, `uses`), with these Targets, each with a `description`. Steps run in the project's folder.

    | Project        | Target   | `depends_on`                                 | Steps                                                                                   |
    |----------------|----------|----------------------------------------------|-----------------------------------------------------------------------------------------|
    | `server`       | `build`  |                                              | `node esbuild.config.cjs`                                                               |
    | `server`       | `test`   |                                              | `npx jest -c jest.config.cts`                                                           |
    | `server`       | `lint`   |                                              | `npx eslint .`, `npx tsc --noEmit -p tsconfig.app.json`, `npx tsc --noEmit -p tsconfig.spec.json` |
    | `web`          | `build`  |                                              | `npx vite build`                                                                        |
    | `web`          | `test`   |                                              | `npx jest -c jest.config.cts`                                                           |
    | `web`          | `lint`   |                                              | `npx eslint .`, `npx tsc --noEmit -p tsconfig.app.json`, `npx tsc --noEmit -p tsconfig.spec.json` |
    | `contracts`    | `test`   |                                              | `npx jest -c jest.config.cts`                                                           |
    | `contracts`    | `lint`   |                                              | `npx eslint .`, `npx tsc --noEmit -p tsconfig.lib.json`, `npx tsc --noEmit -p tsconfig.spec.json` |
    | `track-arcade` | `build`  | `server/build`, `web/build`                  | `true`                                                                                  |
    | `track-arcade` | `test`   | `contracts/test`, `server/test`, `web/test`  | `true`                                                                                  |
    | `track-arcade` | `lint`   | `contracts/lint`, `server/lint`, `web/lint`  | `npx prettier --check .`                                                                |
    | `track-arcade` | `format` |                                              | `npx prettier --write .`                                                                |
    | `track-arcade` | `dev`    | `server/build`                               | `bash scripts/dev.sh` (task D)                                                          |
    | `track-arcade` | `clean`  |                                              | `rm -rf dist coverage out node_modules/.vite .eslintcache`                              |

  - `.notch-version`: `0.2.0` and a newline.
  - `package.json`: `"private": true`; no `version`, no `nx` block; `scripts` keeps only `prod` (`docker compose up --build`, until spec 0005). Remove `nx`, every `@nx/*`, and each devDependency that only Nx used: check `@swc/cli`, `@swc/core`, `@swc/helpers`, `babel-jest`, `jsonc-eslint-parser`, `jiti`, `jest-util` and `ts-node` with `grep` and a trial run, and remove those nothing else uses. Add `globals` (used by task A). Keep `@eslint/js`, `typescript-eslint`, `eslint-config-prettier`, `eslint-plugin-react`, `eslint-plugin-react-hooks`, `eslint-plugin-jsx-a11y`, `eslint-plugin-import`, `ts-jest`, `jest-environment-jsdom`, `jest-environment-node`, `tslib`. Then run `npm install` and commit `package-lock.json`.
  - `apps/web/tsconfig.app.json`, `apps/web/tsconfig.spec.json`: replace `@nx/react/typings/cssmodule.d.ts` and `@nx/react/typings/image.d.ts` with `vite/client`.
  - Deleted: `nx.json`, `apps/server/project.json`, `apps/web/project.json`, `libs/contracts/project.json`, `jest.preset.js`, `jest.config.ts`.
- **Verify:** `notch workspace` exits 0 and lists the four projects with their Versions, Targets and relationships. `notch run build` produces `dist/apps/server/server.js` and `dist/apps/web/index.html`. `npm ls nx` finds nothing. `git grep -l '@nx/' -- ':!docs' ':!CHANGELOG.md'` lists only the files tasks A and B own.
- [x] Done

A task that finds it needs a package the core lacks stops and reports it, and the core is amended (record it under Deviations).

## Tasks

### A. Lint with plain ESLint configs

- **Needs:** core
- **Owns:** `eslint.config.mjs`, `apps/server/eslint.config.mjs`, `apps/web/eslint.config.mjs`, `libs/contracts/eslint.config.mjs`, and any edit under `apps/server/src/`, `apps/web/src/`, `libs/contracts/src/` that only satisfies a lint rule.
- **Brief:** Replace the `@nx/eslint-plugin` presets with plain flat configs. The root config is the base every project config spreads: `@eslint/js` recommended, `typescript-eslint` recommended, `eslint-config-prettier`, `globals` for Node and browser, the ignores it has today (`**/dist`, `**/out-tsc`, `**/vite.config.*.timestamp*`) and the existing `curly: ['error', 'multi-line']` rule. Keep the rule settings Nx's `flat/typescript` and `flat/javascript` presets applied (read them in `node_modules/@nx/eslint-plugin/dist/src/flat-configs/` from a checkout before the core, or with `git stash`), so the rule set doesn't silently shrink or grow. `apps/web` adds what Nx's `flat/react` did, with the same plugins directly: `eslint-plugin-react` (automatic JSX runtime), `eslint-plugin-react-hooks`, `eslint-plugin-jsx-a11y`, `eslint-plugin-import`. `libs/contracts` drops `@nx/dependency-checks` and its JSON parser. In place of `@nx/enforce-module-boundaries`, the base config has a `no-restricted-imports` rule with `patterns` that forbid (1) a relative import that reaches into another project (`apps/*` or `libs/*` through `../`) and (2) any deep import `@track-arcade/contracts/*`. Where a rule now flags code that passed before, fix the code if the rule was on under Nx; otherwise match Nx's setting. No `eslint-disable` comments beyond the one that exists.
- **Verify:** `notch run contracts/lint server/lint web/lint` passes. Adding `import { x } from '../../../libs/contracts/src/index';` to a web source file, or `import { x } from '@track-arcade/contracts/src/events';`, makes `notch run web/lint` fail (remove the probe afterwards). `git grep -n '@nx' -- '*eslint.config.mjs'` finds nothing.
- [x] Done

### B. Test with plain Jest configs

- **Needs:** core
- **Owns:** `apps/server/jest.config.cts`, `apps/web/jest.config.cts`, `libs/contracts/jest.config.cts`, `apps/web/test/**`.
- **Brief:** Drop `preset: '../../jest.preset.js'` and set what the Nx preset gave explicitly: `moduleNameMapper` for `^@track-arcade/contracts$` → `<rootDir>/../../libs/contracts/src/index.ts` (the Nx resolver used to follow `tsconfig.base.json` paths), `modulePathIgnorePatterns` for `dist/` and `out-tsc/`, and for web `testEnvironmentOptions.customExportConditions: ['node', 'require', 'default']`. server and contracts keep `ts-jest` with `tsconfig.spec.json`. web moves from `babel-jest` with `@nx/react/babel` to `ts-jest` with `<rootDir>/tsconfig.spec.json` (`jsx: react-jsx`, CommonJS), keeping its CSS mock and `test/setup.ts`. Keep `testMatch` so exactly the same files run (web currently matches `**/?(*.)+(spec|test).?([mc])[jt]s?(x)` from the Nx preset). Target arguments go straight to Jest, so `-t` works without changes.
- **Verify:** `notch run test` reports contracts 1 suite / 50 tests, server 8 / 214, web 15 / 182, all passing. `cd apps/server && notch run web/test` runs only the web suites. `notch run server/test -- -t Room` runs only tests matching `Room` (others skipped).
- [x] Done

### C. Install notch and slim the Makefile

- **Needs:** core
- **Owns:** `scripts/install-notch.sh`, `Makefile`, `.gitignore`, `.prettierignore`, `.dockerignore`.
- **Brief:** `scripts/install-notch.sh` installs the notch Version from `$NOTCH_VERSION`, or else from the root `.notch-version`, from `https://github.com/twanman1412/notch-cli/releases/download/v<version>/notch-v<version>-<platform>.tar.gz`, after checking it against the `.sha256` next to it. Base it on notch-cli's own `scripts/install-notch.sh` (and its `platform.sh` logic, inlined): it installs into `$NOTCH_INSTALL_DIR`, default `~/.local/bin`, stages the binary so that any failure leaves an installed notch as it was, and on any failure prints one line, `install-notch: <reason>`, on stderr and exits 1. Linux x86_64/arm64 and macOS arm64. The `Makefile` keeps `help` (the default) and `dev-setup`: run the installer, warn on stderr when the install folder is not on the `PATH`, `npm ci`, then write `.env` from `.env.example` with `DEMO_MODE=true` unless `.env` exists (today's `secrets` recipe, folded in). Remove the `.nx` entries from `.gitignore`, `.prettierignore` and `.dockerignore`.
- **Verify:** In a fresh clone in the scratchpad: `NOTCH_INSTALL_DIR=$PWD/bin make dev-setup` installs `bin/notch` reporting `notch 0.2.0`, warns about the `PATH`, writes `.env` with `DEMO_MODE=true`; a second run leaves `.env` untouched. `NOTCH_VERSION=9.9.9 NOTCH_INSTALL_DIR=$PWD/bin scripts/install-notch.sh` exits 1 with one stderr line, and `bin/notch --version` still says `0.2.0`. `make help` lists only `dev-setup`. `shellcheck scripts/install-notch.sh` if available.
- [x] Done

### D. Run the dev server from one Step

- **Needs:** core
- **Owns:** `scripts/dev.sh`.
- **Brief:** The root `dev` Target runs `bash scripts/dev.sh` from the repository root, after `server/build`. The script starts, in the background, `node apps/server/esbuild.config.cjs --watch` and `WEB_DEV_SERVER=true node --enable-source-maps --watch-path=dist/apps/server dist/apps/server/server.js` (what Nx's `server:serve` ran). Non-interactive shells start background jobs with SIGINT ignored, so the script must take care of shutdown itself: on SIGINT or SIGTERM it kills both children, waits for them, then removes its trap and kills itself with SIGINT, so notch sees the Step ended by the interrupt and exits 130. When either child exits on its own, the script stops the other and exits with that child's code.
- **Verify:** `notch run dev`; then `curl -fsS http://127.0.0.1:3000/` returns the web app's HTML, `curl -fsS http://127.0.0.1:3000/api/config` returns JSON, and `curl -fsS 'http://127.0.0.1:3000/socket.io/?EIO=4&transport=polling'` answers. Touching a file in `apps/server/src` restarts the server (log). Sending SIGINT to the process group (as Ctrl-C does) ends notch with 130 and leaves no `esbuild` or `server.js` process behind (`pgrep -f`).
- [x] Done

### E. CI, release workflows and the Docker build

- **Needs:** core
- **Owns:** `.github/workflows/ci.yml`, `.github/workflows/release-pr.yml`, `.github/workflows/release.yml`, `Dockerfile`.
- **Brief:** `ci.yml`: drop `NX_NO_CLOUD`; after `npm ci`, run `scripts/install-notch.sh` with `NOTCH_INSTALL_DIR=$HOME/.local/bin` and add that folder to `$GITHUB_PATH`; then `notch run lint`, and `notch run build` plus `notch run test`. Keep the Docker smoke-test job. `release-pr.yml`: on push to `develop` only, one job that sparse-checks-out `.notch-version`, reads it into an output, and runs `twanman1412/notch-action/release-pr@v1` with `token: ${{ secrets.RELEASE_TOKEN }}` and `notch-version`; no `workflow_dispatch`, no `bump`, no scripts of its own; keep `concurrency: release-pr`. `release.yml`: on a merged pull request from `release/next` into `master`: job `release` runs `release@v1` with `draft: true` and exposes `projects`; then the image job (see the spec's Decisions on the interim before spec 0005): it runs only when `projects` contains `track-arcade` (`contains(fromJSON(needs.release.outputs.projects).*.name, 'track-arcade')`), checks out that project's `tag` and runs `docker build -t track-arcade:<version> .`; then `publish@v1` with `projects`, `needs` both, and `if: ${{ !failure() && !cancelled() && needs.release.result == 'success' }}`. Permissions as the actions document them (`contents: write`, `pull-requests: write`). The `Dockerfile` build stage runs the bundlers directly instead of `npm run build`: `node apps/server/esbuild.config.cjs` and `npx vite build --config apps/web/vite.config.mts`; the runtime stage is unchanged. Read notch-action's `action.yml` files and README for the exact inputs and outputs.
- **Verify:** `actionlint` on the three workflows (via `docker run --rm -v "$PWD":/repo -w /repo rhysd/actionlint:latest` if not installed). `git grep -n -E 'nx|NX_NO_CLOUD|bump|make ' .github/` finds nothing. `docker build -t track-arcade:ci .` succeeds, and the container answers `GET /api/config` with 200 when run with `DEMO_MODE=true`.
- [x] Done

### F. Documentation

- **Needs:** core
- **Owns:** `AGENTS.md`, `README.md`, `ARCHITECTURE.md`, `docs/guides/server-setup.md`, `ROADMAP.md`.
- **Brief:** Replace the Make and Nx commands with `make dev-setup` and the notch Targets of the core (`notch run dev|build|test|lint|format|clean`, `notch run <project>/<target>`, `notch run test -- <jest args>` inside a project, `notch workspace`). Describe the four Versions and their relationships (table from the spec), the `server@`, `web@`, `contracts@` and `v` tags, and the release flow through notch-action (release pull request, drafts, image check, publish). AGENTS.md: the monorepo is a notch Workspace; when a breaking `server` release warns that web still uses server 1, update web until it works with the new major Version, then change `server` in `apps/web/notch.toml`'s `[project.uses]`; never edit `[project.bundles]` by hand. ARCHITECTURE.md: the commands table (no `npm start`, no `make release`), the CI and release paragraph, `.nx/` out of the uninteresting list, and `notch run dev` from the root. ROADMAP.md: rewrite the done Nx items as a monorepo, so no file outside `CHANGELOG.md`, `docs/adr/`, `docs/designs/` and `docs/specs/` mentions Nx. Follow GLOSSARY.md for domain terms and keep each file's existing voice.
- **Verify:** `git grep -n -i -E '\bnx\b|make (dev|build|test|lint|format|clean|release)\b|npm (start|run (build|test|lint|dev))' -- ':!CHANGELOG.md' ':!docs/adr' ':!docs/designs' ':!docs/specs' ':!docs/plans'` finds nothing in the owned files. Every command the docs name exists in the core's Targets.
- [x] Done

## Integration

- **Wires:** nothing new: the core already declares every Target; tasks A–F fill in the files those Targets run. Tag the existing release commit: `server@1.0.2`, `web@1.0.2` and `contracts@1.0.2` as annotated tags on the commit `v1.0.2` points at (`git rev-parse 'v1.0.2^{}'`). Pushing them to `origin` is outward-facing: ask the user first. Before merging: spec status `Implemented` in the spec and `docs/specs/README.md`, and delete this plan.
- **Verify (tooling):**
  - `make dev-setup` criteria: task C's verify, once more on the integrated branch in a fresh clone.
  - `notch workspace` at the root prints `track-arcade`, `server`, `web`, `contracts` with `1.0.2`, their Targets and `(bundles server 1.0.2, web 1.0.2)` / `(bundles contracts 1.0.2; uses server 1)`; exit 0.
  - `notch run clean && notch run build`: both outputs exist.
  - `notch run test`: 50 + 214 + 182 tests, all passing. `cd apps/server && notch run web/test`; `notch run server/test -- -t Room`.
  - `notch run lint` passes; then break, one at a time, Prettier (an extra blank line in a `.ts` file), an ESLint rule (`var x = 1`), a type (`const n: number = 'a'`) in each project, and the two restricted imports: each fails `notch run lint`.
  - `notch run dev`: task D's verify, plus a change to a web file hot-reloads in the browser (`browser` skill: open http://127.0.0.1:3000, edit a heading in `apps/web/src`, see it change without a reload).
  - `notch run format` fixes a misformatted file; `notch run clean` removes `dist/` and `coverage/`.
  - `ls nx.json jest.preset.js jest.config.ts **/project.json` finds nothing; `npm ls nx` is empty; the Nx grep from task F over the whole repository finds nothing; `node -p "require('./package.json').version"` is `undefined` and `private` is `true`; `make help` lists only `dev-setup`.
- **Verify (versioning):** in a scratchpad clone with the three new tags, for each case on a fresh branch from the integrated head, make the commit and run `notch version --all --dry-run`:
  - `fix(web): …` touching `apps/web/src`: web and track-arcade 1.0.2 → 1.0.3; nothing for server and contracts.
  - `fix(contracts): …` in `libs/contracts/src`: all four → 1.0.3.
  - `feat(contracts): …`: all four → 1.1.0.
  - `feat(server)!: …` in `apps/server/src`: server and track-arcade → 2.0.0, stderr warns `web uses server 1, but server is at 2.0.0`; with `server = "2"` in `apps/web/notch.toml` the warning is gone.
  - `docs: …` on a root file: nothing to release, exit 4. `fix: …` on `compose.yaml`: track-arcade alone.
  - A real `notch version --all` after the `feat(contracts)` commit: `[project.bundles]` in all three bundlers hold `1.1.0`, `apps/web/notch.toml` still says `server = "1"`.
  - The migration commits themselves (`chore`, `build`, `ci`, `docs`) must not count as releasable for the members; check `notch version --all --dry-run` on the integrated head and record what it reports.
- **Verify (release workflows):** statically, now: task E's actionlint and grep, and a read against notch-action's README that each criterion's behaviour comes from the action with these inputs. Live, after this branch is merged (they need pushes to `develop` and a release merge): the `release-pr` log shows notch 0.2.0 being installed; the release pull request title, body and commit; a merge tags only the released projects, keeps drafts until the image job passes or is skipped, then publishes and merges back. Report these as open until the first release.
- **Verify (docs):** ADR 0002 says superseded by ADR 0013 (already on this branch); task F's grep.
- [x] Done

## Deviations

1. **E, permissions:** both workflows set `permissions: contents: read`, not `contents: write` and `pull-requests: write`. notch-action does every write with `RELEASE_TOKEN`, and its README gives `GITHUB_TOKEN` only `contents: read` for jobs that check out.
2. **C, `make help`:** `help` has no `##` description, so `make help` lists only `dev-setup`.
3. **F, grep:** the Nx grep's `make (dev|…)\b` matches `make dev-setup`, which the docs must name. Integration runs it with `make dev-setup` excluded.
4. **A, `confusing-browser-globals`:** Nx's react preset read `no-restricted-globals` from this package, which left with Nx. Its list (v1.0.11) is inlined in `apps/web/eslint.config.mjs` rather than adding the package to the core.
5. **A, extra boundary pattern:** `no-restricted-imports` also forbids `^(\.\./)+(server|web|contracts)/src(/|$)`, an import from one app into a sibling without passing through `apps/`.
6. **A, globals:** Node and browser globals apply to every file in the base (Nx gave TypeScript files none; `no-undef` is off there, so no result changes). `parserOptions.tsconfigRootDir` is not carried over (no typed rules). `eslint --print-config` on 13 sample files is otherwise identical to Nx.
7. **D, server waits for the first build:** `esbuild.config.cjs` deletes `dist/apps/server` on start, and `node --watch-path` then watches the deleted folder and restarts only once. `scripts/dev.sh` marks the old folder with `.stale` and starts the server once a fresh `server.js` exists. It polls its children instead of `wait -n` (macOS bash 3.2).
8. **Merge:** the leftover local `.nx/` cache, no longer ignored, failed `prettier --check`; deleted from the working copy (nothing tracked).
9. **Integration, Nx grep:** two comments in task A's ESLint configs named Nx, which task F's grep (over its owned files) did not cover. Reworded them, and renamed `NX_RULES` to `BASE_RULES` in `eslint.config.mjs`.
10. **Integration, versioning cases:** `develop` holds three unreleased `feat` commits since `v1.0.2` (#13, #15, #16), so `notch version --all --dry-run` on the integrated head reports all four projects 1.0.2 → 1.1.0, and the first release will be 1.1.0. To check each case with only its own commit, the scratchpad clone moved the four 1.0.2 tags to the integrated head. With the tags on `cb8da3b` (the last `feat`), the 15 migration commits alone report nothing to release (exit 4).
