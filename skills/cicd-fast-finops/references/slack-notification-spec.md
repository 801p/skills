# Slack CI/CD Notification Specification

## Design Goals

1. **One Live-Updating Card per Deploy (Zero Channel Spam)**:
   - Post a single rich Block Kit message on deploy start via `https://slack.com/api/chat.postMessage` and persist its `ts`.
   - Update that exact message in place via `https://slack.com/api/chat.update` at every milestone (`init`, `build`, `deploy`, live ECS stabilization status changes, `success`, `failure`).
2. **High-Signal CI Alerts Only**:
   - Do **not** post Slack messages for passing PRs or routine commits.
   - Notify Slack on **`main` CI failure** (`if: failure() && github.ref == 'refs/heads/main'`) with commit SHA, commit message, actor, and direct Actions log link.
3. **DRY, Non-Blocking, Secret-Safe Implementation**:
   - Replace 200+ lines of duplicated inline `curl` + `jq` JSON blocks in YAML with `.github/scripts/slack-notify.mjs` (Node 22 native `fetch`, zero npm dependencies).
   - Never hardcode `SLACK_CHANNEL_ID` in workflow YAML — always read `${{ vars.SLACK_CHANNEL_ID }}` (can be overridden per GitHub Environment: `production` vs `development`).
   - Guard activation with `vars.SLACK_ENABLED == 'true'`. Inside the script, exit `0` gracefully if `SLACK_BOT_TOKEN` or `SLACK_CHANNEL_ID` is empty, or if Slack returns a network error / 10s timeout. A Slack outage must **never** fail a healthy production deployment.
   - Never interpolate `${{ ... }}` directly inside `run:` shell code; pass all values through `env:`.

## Required Repository / Environment Configuration

| Type | Name | Scope | Purpose |
|---|---|---|---|
| Secret | `SLACK_BOT_TOKEN` | Repo or Org | Bot User OAuth Token (`xoxb-...`) with `chat:write` scope |
| Variable | `SLACK_ENABLED` | Repo or Env | `'true'` to enable notifications; any other value cleanly skips |
| Variable | `SLACK_CHANNEL_ID` | Repo or Env | Target Slack channel ID (e.g. separate channels for `production` vs `development`) |

## Visual Card Contract (Slack Block Kit Attachment)

| State | Sidebar Color | Header | Fields | Context / Progress |
|---|---|---|---|---|
| `started` | `#1E90FF` (Blue) | `:rocket: [<Service>] 배포 시작` | 서비스, 브랜치, 커밋(`sha` + 1줄 메시지), 작성자 | `:loading: *초기화* : AWS 인증, ECR 로그인 중...` |
| `progress` | `#1E90FF` (Blue) | `:rocket: [<Service>] 배포 진행 중` | 동일 4필드 | 완료 단계 `:white_check_mark: ... _(Xs)_` 누적 + 현재 단계 `:loading:` |
| `success` | `#36a64f` (Green) | `:white_check_mark: [<Service>] 배포 성공` | 서비스, 총 소요 시간(`X분 Y초`), 커밋, `<RUN_URL\|로그 보기>` | 전 단계 완료 체크 + 단계별 소요 시간 |
| `failure` | `#ff0000` (Red) | `:x: [<Service>] 배포 실패` | 서비스, 총 소요 시간, 커밋, `<RUN_URL\|실패 원인 보기>` | 완료 단계 + `:x: *실패 지점*` 안내 |
| `ci_failure` | `#ff0000` (Red) | `:rotating_light: [CI] main 빌드/검증 실패` | 저장소, 브랜치, 커밋, `<RUN_URL\|실패 로그 보기>` | 작성자 및 즉시 확인 안내 |

## ECS Live Stabilization Polling Pattern

Instead of opaque `wait-for-service-stability: true` (which gives zero Slack feedback for 2–5 minutes):
1. Set `wait-for-service-stability: false` on `aws-actions/amazon-ecs-deploy-task-definition`.
2. Poll `aws ecs describe-services` every 5 seconds (10-minute timeout).
3. Update the Slack card **only when `RUNNING/DESIRED|DEPLOY_COUNT` changes** (avoiding rate limits while showing live `1/1 RUNNING, 이전 태스크 드레이닝` transitions).
4. Optional upgrade: support AWS ECS Early Success Criteria (`aws ecs list-service-deployments` / `describe-service-deployments`) when using ECS blue/green or early-success rollouts.
5. Run a live HTTP health check (`curl -sf`) before flipping the Slack card to green `#36a64f`.
