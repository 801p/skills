---
name: cicd-fast-finops
description: >-
  Audit and optimize CI/CD pipelines for maximum speed, Blacksmith/GitHub Actions FinOps cost efficiency,
  supply-chain hardening (100% SHA pinning), local Git hooks (<9s), and live-updating Slack notifications.
  Use when asked to speed up CI/CD, reduce runner bills, optimize TypeScript/Next.js/NestJS monorepo builds
  with tsgo/Bun/Turbopack, consolidate multi-job workflows, harden GitHub Actions, configure branch Rulesets/Merge Queue,
  or add Slack CI/CD deployment progress notifications.
license: MIT
---

# CI/CD Fast & FinOps Optimization Skill (with Slack Live Notifications)

Transform any repository's CI/CD pipeline into a **fast, cost-optimal, supply-chain-hardened, observable pipeline** without weakening a single check.

## Three Unbreakable Rules (Outrank Speed)

1. **Full verification before `main`**: Every code change reaching `main` (and `merge_group`) must run the full suite. Never disable required checks to chase speed.
2. **Never hide failures**: No blanket retries, widened timeouts, or skipped tests. After optimizing, run a **sabotage test** (inject a real type/unit error) and confirm CI fails fast.
3. **Never check less**: Existing lint, test, typecheck, and security checks only stay or grow. Before replacing any compiler/linter/runner, run old and new side by side and verify output parity.

---

## Execution Workflow (6 Phases)

### Phase 1 — Audit & Measure Before Changing Anything

Never guess where time or money goes. Measure first on the current codebase:

1. **Pull recent cloud CI history** (if GitHub remote exists):
   ```bash
   gh run list --limit 30 --json databaseId,workflowName,event,status,conclusion,createdAt,updatedAt
   ```
   Split jobs into waiting, setup, and running. Count how many jobs run per push/PR and calculate billed minutes under the runner's billing model (see [references/blacksmith-finops-matrix.md](./references/blacksmith-finops-matrix.md)).
2. **Measure local BEFORE baselines (COLD and WARM)**:
   - Time every step individually: dependency install (`npm ci` / `pnpm install` vs `bun install --frozen-lockfile --ignore-scripts` in an isolated temp dir), linters (`npx -y` overhead!), unit tests, each workspace build, and full `next build` line-by-line timestamps.
   - Check hidden bottlenecks: Next.js internal non-incremental `tsc` often consumes 50%+ of warm builds; `npx -y` calls often consume 90%+ of fast lint scripts.
3. **Audit existing workflows for waste & security debt**:
   - Floating action tags (`@v4`) vs 40-char Commit SHAs
   - Missing `permissions: {}` or `persist-credentials: false`
   - Direct `${{ ... }}` interpolation inside `run:` (script injection risk)
   - Missing `concurrency: cancel-in-progress`, Draft PR guards, or `filter: blob:none`
   - Copy-pasted inline Slack `curl`/`jq` blocks or hardcoded channel IDs

---

### Phase 2 — Accelerate Tooling (Zero Weakening)

Apply only measured wins and verify side-by-side parity before switching:

1. **Pin TypeScript 7 native compiler (`tsgo`)**:
   - Install `@typescript/native-preview` with `--save-exact` (verify zero `postinstall` scripts so `--ignore-scripts` and Alpine Docker builds stay compatible).
   - Modernize legacy `moduleResolution: "Node"` (node10) to `"Node16"` (or `"bundler"` for ESM/Next apps) and add `declare module '*.css';` if `noUncheckedSideEffectImports` flags CSS imports.
   - Run `tsc` and `tsgo` side by side: verify 0-error parity, identical emitted file count (including NestJS `design:paramtypes` decorator metadata), and runtime module loading. Keep `build:tsc` / `typecheck:tsc` fallback scripts.
2. **Eliminate `npx -y` runtime resolution**:
   - Pin CLI tools (e.g. `@google/design.md`) in `devDependencies` (`--save-exact`) and invoke `node_modules/.bin/<tool>` directly.
3. **Decouple Next.js duplicate serial `tsc` + enable Turbopack**:
   - Run `next typegen` → `tsgo -p tsconfig.json --noEmit` (fail-fast in <1s, zero `.next/types` race) → `next build --turbopack` with an opt-in guard (`EXTERNAL_TYPECHECK=1`).
   - In `next.config.ts`, set `typescript: { ignoreBuildErrors: process.env.EXTERNAL_TYPECHECK === '1' }` so bare `next build` invocations NEVER bypass typechecking.
   - Verify `NEXT_STANDALONE=true` if deployed via Docker standalone.
4. **Bun for CI installs & lockfile caching**:
   - Generate `bun.lock` (`bun install --lockfile-only --ignore-scripts`) while preserving `package-lock.json` / `pnpm-lock.yaml` if Dockerfiles or supply-chain scanners rely on them.

---

### Phase 3 — Choose the FinOps-Optimal Runner Topology

Consult [references/blacksmith-finops-matrix.md](./references/blacksmith-finops-matrix.md) before designing jobs.

- **Critical Blacksmith / GitHub Actions Rule**: Both GitHub-hosted runners and Blacksmith bill **per minute per job (rounded up)**, not per second (`blacksmith-4vcpu-ubuntu-2404` = `$0.008/min`, `2vcpu` = `$0.004/min`).
- **Decision Threshold**:
  - **Total compute < 40s on 4vCPU** → **Single-Runner In-Process Parallel** (use [templates/ci-single-job-parallel.yml](./templates/ci-single-job-parallel.yml) + [templates/ci-local.mjs](./templates/ci-local.mjs)). One checkout, one cache restore, all tracks run concurrently via `Promise.all` inside one job. Result: **faster wall-clock AND up to -80% lower runner billing** (1 billed min vs 5 billed mins).
  - **Total compute > 40s or heavy test suite** → Split slow test files first (<20s each), then shard across runners balanced by recorded file timings. Keep lightweight gate/lint checks folded into one job.
- **Caching & Clone**:
  - Always use `filter: blob:none` on `actions/checkout`.
  - Cache `node_modules` (keyed by lockfile, restored from `main`) and `.next/cache` (seeded from `main`). Skip `bun install` when `cache-hit == 'true'`.

---

### Phase 4 — Supply-Chain Hardening, Branch Protection & Local Hooks

Consult [references/supply-chain-and-rulesets.md](./references/supply-chain-and-rulesets.md):

1. **100% 40-char Full Commit SHA Pinning**:
   - Resolve every action SHA live via `gh api repos/<owner>/<repo>/commits/<tag> --jq .sha` (never guess or copy unverified SHAs!).
   - Set top-level `permissions: {}`, explicit job-level least-privilege `permissions:`, and `persist-credentials: false` on every checkout.
   - Pass all `${{ ... }}` values through `env:` blocks — NEVER interpolate `${{ ... }}` directly inside `run:` shell commands.
2. **Branch Protection / Rulesets**:
   - Enable `main` Ruleset with `deletion`, `non_fast_forward`, `pull_request`, and `required_status_checks` (`strict: true`).
   - Add `merge_group:` trigger in `ci.yml`. Note: native `merge_queue` on **private** org repos requires GitHub Enterprise Cloud; on **GitHub Team**, pair Strict `required_status_checks` + `allow_auto_merge: true` + `delete_branch_on_merge: true`.
   - Watch the `paths-ignore` + Required Status Check deadlock: if non-admin contributors frequently open docs-only PRs, handle docs skip inside the job instead of workflow-level `paths-ignore` so the required check still reports green.
3. **Enforce Local Git Hooks (< 9s Budget)**:
   - Commit `.githooks/pre-commit` (lint + fast unit tests, <1s) and `.githooks/pre-push` (lint + unit + posture + parallel `tsgo` typecheck, <9s) + a `hooks:install` script (`git config core.hooksPath .githooks`).

---

### Phase 5 — Slack Notifications (Brushed-Up Live Progress & High-Signal Alerts)

Consult [references/slack-notification-spec.md](./references/slack-notification-spec.md) and drop in [templates/slack-notify.mjs](./templates/slack-notify.mjs) (plus [templates/deploy-ecs-blacksmith-slack.yml](./templates/deploy-ecs-blacksmith-slack.yml) for ECS CD):

1. **Signal-to-Noise Policy**:
   - **CD (Deploy workflows)**: Post **one** live-updating Block Kit card via `chat.postMessage` and update it in place (`chat.update` with `ts`) across milestones (`started` → `init` → `build` → `deploy` → `stabilize` → `success`/`failed`) with per-stage durations and direct Actions log link.
   - **CI workflows**: Do NOT spam Slack on passing PRs. Notify ONLY on **`main` CI failure** (red alert with commit SHA, author, failing stage, and log URL).
2. **Mandatory Brush-Up Rules (Never Repeat Legacy Anti-Patterns)**:
   - **Zero inline 200-line curl/jq duplication**: Use `.github/scripts/slack-notify.mjs` (Node 22 built-in `fetch`, zero external deps).
   - **Zero hardcoded Channel IDs**: Read `vars.SLACK_CHANNEL_ID` (overridable per GitHub Environment: `production` vs `development`), `vars.SLACK_ENABLED == 'true'`, and `secrets.SLACK_BOT_TOKEN`.
   - **Non-blocking & Timeout-guarded**: Every Slack API call uses a 10s `AbortSignal.timeout(10000)` and exits `0` on network/Slack outage so Slack downtime NEVER fails a healthy CI/CD run.
   - **Branch-aware concurrency for CD**: `cancel-in-progress: ${{ github.ref_name != 'main' }}` (cancel superseded `develop` deploys; never cancel in-flight `main` production deploys).

---

### Phase 6 — Verify & Report Before/After Numbers

Before declaring completion:
1. **Sabotage Test**: Inject a real type error (`TS2322`), run local CI, confirm fail-fast red exit (<2s), then revert.
2. **SHA & Posture Audit**: Verify every action SHA in `.github/workflows/*.yml` exists via `gh api`.
3. **Live Cloud Run**: Open a PR, verify required check passes and merges, measure live `main` run duration & billed minutes.
4. **Deliver a Concrete Before/After Table**:
   - Local CI (COLD & WARM, with/without install), typecheck, lint, install, fail-fast latency, local `pre-push` hook
   - Cloud CI wall-clock, active compute seconds, billed runner minutes/run, and projected monthly runner cost (including free-tier headroom)
   - Security & governance checklist (SHA pinning %, least privilege, Ruleset, Slack status)
