# Supply-Chain Hardening (Mercari 7-Point) & Branch Rulesets Guide

## 1. Mercari 7-Point GitHub Actions Checklist

Every workflow generated or edited by this skill MUST satisfy all 7 controls:

1. **100% 40-char Full Commit SHA Pinning**:
   - Every external `uses:` must pin a 40-hex-char commit SHA with a version comment:
     `uses: actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683 # v4.2.2`
   - Always verify SHAs against the live GitHub API before committing (catches 1-char typos!):
     ```bash
     gh api repos/<owner>/<repo>/commits/<tag> --jq '.sha'
     ```
2. **Least-Privilege `GITHUB_TOKEN`**:
   - Top-level `permissions: {}` on every workflow.
   - Explicit job-level `permissions:` (`contents: read`; add `id-token: write` only on OIDC deploy jobs).
3. **No Persisted Git Credentials**:
   - Set `persist-credentials: false` on every `actions/checkout`.
4. **Zero Script Injection**:
   - Never embed `${{ github.event.pull_request.title }}`, `${{ github.event.head_commit.message }}`, `${{ steps.*.outputs.* }}`, or `${{ github.head_ref }}` directly inside `run:` shell strings. Always pass them via `env:` and reference `"$ENV_VAR"` in shell.
5. **No Unsafe `pull_request_target` Head Checkout**:
   - Use `pull_request`, never `pull_request_target` with PR head checkout.
6. **Lifecycle Scripts Disabled in CI**:
   - Always pass `--ignore-scripts` to `bun install --frozen-lockfile --ignore-scripts` or `npm ci --ignore-scripts`.
7. **Governance Files Present**:
   - `.github/CODEOWNERS` protecting `.github/**`
   - `.github/dependabot.yml` with `package-ecosystem: "github-actions"`
   - Dependency cooldown (e.g. Renovate `minimumReleaseAge: "7 days"`).

## 2. Verified Action Commit SHAs (Verified via GitHub API)

Always re-verify when upgrading versions:

| Action | Tag | Verified 40-char Commit SHA |
|---|---|---|
| `actions/checkout` | `v4.2.2` | `11bd71901bbe5b1630ceea73d27597364c9af683` |
| `actions/setup-node` | `v4.1.0` | `39370e3970a6d050c480ffad4ff0ed4d3fdee5af` |
| `oven-sh/setup-bun` | `v2.0.2` | `735343b667d3e6f658f44d0eca948eb6282f2b76` |
| `actions/cache` | `v4.2.3` | `5a3ec84eff668545956fd18022155c47e93e2684` |
| `dorny/paths-filter` | `v3.0.2` | `de90cc6fb38fc0963ad72b210f1f284cd68cea36` |
| `aws-actions/configure-aws-credentials` | `v4` | `7474bc4690e29a8392af63c5b98e7449536d5c3a` |
| `aws-actions/amazon-ecr-login` | `v2` | `7290e214a610b32bc0eef81748948b6d466a8783` |
| `aws-actions/amazon-ecs-render-task-definition` | `v1` | `8d79160660ad39c402a16e5fc7cd2a32e8f7d6b7` |
| `aws-actions/amazon-ecs-deploy-task-definition` | `v2` | `a00d4d57ac0de1a99b39fe469f3d898d38717c2b` |
| `useblacksmith/setup-docker-builder` | `v1` | `00b770997181b0ea829a64add3dbd306fe9cfa25` |
| `useblacksmith/build-push-action` | `v2` | `9b0579bbec7a6cad2f171596c57e7ac1e7658850` |

## 3. Branch Rulesets, Merge Queue & GitHub Plan Reality

- **Public org repos / GitHub Enterprise Cloud (private)**: Enable native `merge_queue` rule (`SQUASH`, `ALLGREEN`) + `required_status_checks`.
- **GitHub Team (private org repos)**: Native `merge_queue` returns HTTP `422 Invalid rule 'merge_queue'`. Instead, configure:
  1. Repository Ruleset on `~DEFAULT_BRANCH` (`deletion`, `non_fast_forward`, `pull_request`, `required_status_checks` with `strict_required_status_checks_policy: true`).
  2. Repository settings: `allow_auto_merge: true`, `delete_branch_on_merge: true`.
  3. Keep `merge_group:` in `ci.yml` so upgrading to Enterprise activates Merge Queue with zero YAML changes.

## 4. `paths-ignore` + Required Status Check Deadlock

- Workflow-level `paths-ignore: ['docs/**']` achieves `$0` runner cost on docs-only PRs, **but** prevents required status checks from reporting, leaving non-admin docs PRs in `BLOCKED` state.
- If non-admin contributors frequently submit docs-only PRs, replace workflow-level `paths-ignore` with a fast in-job check (`git diff --name-only`) that skips heavy builds and exits `0` cleanly in ~5 seconds.
