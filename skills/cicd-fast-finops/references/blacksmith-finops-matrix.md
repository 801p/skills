# Blacksmith & GitHub Actions FinOps Decision Matrix

## 1. Billing Reality (Per-Job Minute Rounding)

Both GitHub-hosted runners and Blacksmith bill **per minute per job (rounded up)** — NOT per second.

| Runner | vCPU / RAM | Rate (Linux x64) | Free Tier (Org/mo) |
|---|---|---|---|
| `blacksmith-2vcpu-ubuntu-2404` | 2 vCPU / 8 GB | `$0.004 / min` | 3,000 min |
| `blacksmith-4vcpu-ubuntu-2404` | 4 vCPU / 16 GB | `$0.008 / min` | 1,500 min (equiv.) |
| `blacksmith-8vcpu-ubuntu-2404` | 8 vCPU / 32 GB | `$0.016 / min` | 750 min (equiv.) |

### The Multi-Job Cost Trap

When tooling optimizations (`tsgo`, Turbopack, pinned local linters, Bun) shrink total build + check compute under ~40 seconds, splitting CI into 5 small jobs (e.g. `changes` 4s + `lint/unit` 16s + `api` 13s + `web` 22s + `gate` 4s):
- Repeats runner allocation, checkout, Node/Bun setup, and cache restore 3–5 times (**slower wall-clock**: ~51s vs ~35s).
- Triggers per-job minute rounding **5 times** (**5 billed min = `$0.040/run`** vs **1 billed min = `$0.008/run`** — **5x more expensive**!).

## 2. Topology Decision Tree

| Total Compute on 4vCPU (after tooling optimization) | Recommended Topology | Expected Billed Min/Run | Why |
|---|---|---:|---|
| **<= 40s** (typical JS/TS monorepo with `tsgo` + Turbopack) | **1 job (`blacksmith-4vcpu`) running `Promise.all` in-process** | **1 min (`$0.008`)** | Eliminates duplicate setup/cache restores AND 5x minute rounding. Both faster and 80% cheaper. |
| **40s ~ 120s** (medium integration tests or multi-runtime) | **2 jobs** (fold all fast checks + builds into 1 job; run heavy test suite in 1 job) | **2–3 min** | Keeps wall-clock <60s without paying for 4-second orchestration jobs. |
| **> 120s** (large test suites, >1,000 tests) | **Split slow test files (<20s each) first, then timing-balanced shards** | Scales with shards | Never add machines before splitting single files that exceed 35s. |

## 3. Runner Sizing Rule for Mixed Workloads

- **Heavy builds / Docker Buildx / Next.js + parallel `tsgo`**: `blacksmith-4vcpu-ubuntu-2404` (`$0.008/min`).
- **Pure orchestration / tiny lint-only / docs-only jobs** (if separate jobs are unavoidable): downgrade to `blacksmith-2vcpu-ubuntu-2404` (`$0.004/min`, -50%).

## 4. High-Hit-Rate Caching Formula (>95% PR Cache Hit)

1. Always use `filter: blob:none` on `actions/checkout`.
2. Seed caches from `main` using prefix `restore-keys`:
   - `node_modules` + `~/.bun/install/cache` keyed by `hashFiles('bun.lock', 'package-lock.json')`
   - `apps/web/.next/cache` keyed by lockfile + source hash, falling back to lockfile prefix
3. Guard `bun install --frozen-lockfile --ignore-scripts` with `if: steps.nm-cache.outputs.cache-hit != 'true'`.
4. Never cache `.next/types` or `dist` across mismatched builds without invalidating on source hashes.

## 5. Standard Monthly Cost Formula for Reporting

When reporting before/after FinOps savings, always compute using real observed durations and an explicit volume assumption (e.g., 500 pushes/PRs per month = 350 code runs + 150 skipped via draft/docs filters & local pre-push hook):

```text
Monthly Billed Minutes = (Code Runs × Sum of ceil(job_seconds / 60)) + (Skipped Runs × 0)
Monthly List Cost ($)  = Monthly Billed Minutes × Runner Rate ($0.008 for 4vcpu)
Net Billable Cost ($)  = max(0, Monthly Billed Minutes - Org Free Tier) × Runner Rate
```
