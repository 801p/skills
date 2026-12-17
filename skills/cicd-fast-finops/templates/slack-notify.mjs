#!/usr/bin/env node
/**
 * Zero-dependency Slack CI/CD Live Progress & Failure Notifier (Node 22+ native fetch).
 * Drop into: .github/scripts/slack-notify.mjs
 *
 * Modes (--mode):
 *   started    : Post initial deploy progress card (writes ts=<slack_ts> to GITHUB_OUTPUT)
 *   progress   : Update existing deploy card in-place using SLACK_TS
 *   success    : Flip existing deploy card to green (#36a64f) with total duration & log link
 *   failure    : Flip existing deploy card to red (#ff0000) with failure log link
 *   ci_failure : Post red alert card when main branch CI fails (never spams passing PRs)
 *
 * Environment variables (all passed via GitHub Actions `env:`, never interpolated in shell):
 *   SLACK_ENABLED      : 'true' to activate (exits 0 silently otherwise)
 *   SLACK_BOT_TOKEN    : Bot User OAuth Token (xoxb-..., chat:write scope)
 *   SLACK_CHANNEL_ID   : Target channel ID (from vars.SLACK_CHANNEL_ID, never hardcoded)
 *   SLACK_TS           : Message timestamp returned by `started` mode (for chat.update)
 *   SERVICE_NAME       : Short display name (e.g. Web, API, Admin)
 *   TARGET_SERVICE     : ECS service or repo name (e.g. prod-web)
 *   BRANCH_NAME        : Git branch name
 *   COMMIT_SHA         : Full commit SHA (auto-shortened to 7 chars)
 *   COMMIT_MSG         : Commit message (first line used)
 *   ACTOR              : GitHub actor triggering the workflow
 *   RUN_URL            : Direct GitHub Actions run URL
 *   PROGRESS_TEXT      : Multi-line Slack mrkdwn progress summary
 *   TOTAL_DURATION     : Human-readable total duration (e.g. "1m 12s" or "28s")
 *   ERROR_DETAIL       : Optional failure context
 */
import fs from 'node:fs';

function argValue(flag, fallback = '') {
  const idx = process.argv.indexOf(flag);
  return idx !== -1 && process.argv[idx + 1] ? process.argv[idx + 1] : fallback;
}

function writeOutput(key, value) {
  const outFile = process.env.GITHUB_OUTPUT;
  if (!outFile || !value) return;
  fs.appendFileSync(outFile, `${key}=${String(value).replace(/\r?\n/g, ' ')}\n`);
}

function buildPayload(mode, env) {
  const channel = env.SLACK_CHANNEL_ID;
  const ts = env.SLACK_TS || '';
  const serviceName = env.SERVICE_NAME || 'App';
  const targetSvc = env.TARGET_SERVICE || env.GITHUB_REPOSITORY || 'service';
  const branch = env.BRANCH_NAME || env.GITHUB_REF_NAME || 'main';
  const shortSha = (env.COMMIT_SHA || env.GITHUB_SHA || 'unknown').slice(0, 7);
  const firstLineMsg = (env.COMMIT_MSG || 'Manual trigger').split(/\r?\n/)[0].slice(0, 120);
  const actor = env.ACTOR || env.GITHUB_ACTOR || 'github-actions';
  const runUrl =
    env.RUN_URL ||
    (env.GITHUB_SERVER_URL && env.GITHUB_REPOSITORY && env.GITHUB_RUN_ID
      ? `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}`
      : '');
  const progress = env.PROGRESS_TEXT || '';
  const totalDur = env.TOTAL_DURATION || '-';

  if (mode === 'ci_failure') {
    return {
      endpoint: 'https://slack.com/api/chat.postMessage',
      body: {
        channel,
        attachments: [
          {
            color: '#ff0000',
            blocks: [
              {
                type: 'header',
                text: { type: 'plain_text', text: `:rotating_light: [CI] ${serviceName} 검증 실패`, emoji: true },
              },
              {
                type: 'section',
                fields: [
                  { type: 'mrkdwn', text: `*:package: 저장소:*\n${targetSvc}` },
                  { type: 'mrkdwn', text: `*:twisted_rightwards_arrows: 브랜치:*\n${branch}` },
                  { type: 'mrkdwn', text: `*:memo: 커밋:*\n\`${shortSha}\` ${firstLineMsg}` },
                  { type: 'mrkdwn', text: `*:bust_in_silhouette: 작성자:*\n${actor}` },
                ],
              },
              { type: 'divider' },
              {
                type: 'context',
                elements: [
                  {
                    type: 'mrkdwn',
                    text: runUrl
                      ? `:x: ${env.ERROR_DETAIL || 'CI 필수 게이트가 실패했습니다.'} · <${runUrl}|실패 로그 보기>`
                      : `:x: ${env.ERROR_DETAIL || 'CI 필수 게이트가 실패했습니다.'}`,
                  },
                ],
              },
            ],
          },
        ],
      },
    };
  }

  const isUpdate = mode !== 'started' && Boolean(ts);
  const endpoint = isUpdate
    ? 'https://slack.com/api/chat.update'
    : 'https://slack.com/api/chat.postMessage';

  const configByMode = {
    started: {
      color: '#1E90FF',
      header: `:rocket: [${serviceName}] 배포 시작`,
      sectionTitle: '*배포 진행 상황*',
      fields: [
        { type: 'mrkdwn', text: `*:package: 서비스:*\n${targetSvc}` },
        { type: 'mrkdwn', text: `*:twisted_rightwards_arrows: 브랜치:*\n${branch}` },
        { type: 'mrkdwn', text: `*:memo: 커밋:*\n\`${shortSha}\` ${firstLineMsg}` },
        { type: 'mrkdwn', text: `*:bust_in_silhouette: 작성자:*\n${actor}` },
      ],
    },
    progress: {
      color: '#1E90FF',
      header: `:rocket: [${serviceName}] 배포 진행 중`,
      sectionTitle: '*배포 진행 상황*',
      fields: [
        { type: 'mrkdwn', text: `*:package: 서비스:*\n${targetSvc}` },
        { type: 'mrkdwn', text: `*:twisted_rightwards_arrows: 브랜치:*\n${branch}` },
        { type: 'mrkdwn', text: `*:memo: 커밋:*\n\`${shortSha}\` ${firstLineMsg}` },
        { type: 'mrkdwn', text: `*:bust_in_silhouette: 작성자:*\n${actor}` },
      ],
    },
    success: {
      color: '#36a64f',
      header: `:white_check_mark: [${serviceName}] 배포 성공`,
      sectionTitle: '*배포 완료 상황*',
      fields: [
        { type: 'mrkdwn', text: `*:package: 서비스:*\n${targetSvc}` },
        { type: 'mrkdwn', text: `*:stopwatch: 총 소요 시간:*\n${totalDur}` },
        { type: 'mrkdwn', text: `*:memo: 커밋:*\n\`${shortSha}\` ${firstLineMsg}` },
        { type: 'mrkdwn', text: runUrl ? `*:link: Actions:*\n<${runUrl}|로그 보기>` : `*:bust_in_silhouette: 작성자:*\n${actor}` },
      ],
    },
    failure: {
      color: '#ff0000',
      header: `:x: [${serviceName}] 배포 실패`,
      sectionTitle: '*:warning: 배포 중 오류 발생*',
      fields: [
        { type: 'mrkdwn', text: `*:package: 서비스:*\n${targetSvc}` },
        { type: 'mrkdwn', text: `*:stopwatch: 소요 시간:*\n${totalDur}` },
        { type: 'mrkdwn', text: `*:memo: 커밋:*\n\`${shortSha}\` ${firstLineMsg}` },
        { type: 'mrkdwn', text: runUrl ? `*:link: 로그:*\n<${runUrl}|실패 원인 보기>` : `*:bust_in_silhouette: 작성자:*\n${actor}` },
      ],
    },
  };

  const cfg = configByMode[mode] || configByMode.progress;
  const blocks = [
    { type: 'header', text: { type: 'plain_text', text: cfg.header, emoji: true } },
    { type: 'section', fields: cfg.fields },
    { type: 'divider' },
    { type: 'section', text: { type: 'mrkdwn', text: cfg.sectionTitle } },
    {
      type: 'context',
      elements: [
        {
          type: 'mrkdwn',
          text: progress || env.ERROR_DETAIL || '상세 로그는 GitHub Actions 링크에서 확인하세요.',
        },
      ],
    },
  ];

  return {
    endpoint,
    body: {
      channel,
      ...(isUpdate ? { ts } : {}),
      attachments: [{ color: cfg.color, blocks }],
    },
  };
}

async function main() {
  const mode = argValue('--mode', 'progress');
  const env = process.env;

  if (env.SLACK_ENABLED !== 'true') {
    console.log('[slack-notify] Skipped (SLACK_ENABLED != true)');
    return;
  }
  if (!env.SLACK_BOT_TOKEN || !env.SLACK_CHANNEL_ID) {
    console.log('[slack-notify] Skipped (missing SLACK_BOT_TOKEN or SLACK_CHANNEL_ID)');
    return;
  }

  const { endpoint, body } = buildPayload(mode, env);

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.SLACK_BOT_TOKEN}`,
        'Content-Type': 'application/json; charset=utf-8',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json.ok === false) {
      console.warn(`[slack-notify] Non-blocking warning (${mode}): HTTP ${res.status} ${json.error || ''}`);
      return;
    }
    if (mode === 'started' && json.ts) {
      writeOutput('ts', json.ts);
    }
    console.log(`[slack-notify] Sent mode=${mode} ts=${json.ts || env.SLACK_TS || '-'}`);
  } catch (err) {
    // Never fail a healthy CI/CD job due to transient Slack API issues
    console.warn(`[slack-notify] Non-blocking error (${mode}): ${err.message}`);
  }
}

main();
