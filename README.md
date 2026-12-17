# 801 Planet Agent Skills (`801p/skills`)

Production-grade **CI/CD, Cloud, FinOps, and Supply-Chain Security** Agent Skills built and battle-tested by [801 Planet](https://801pla.net).

Compatible with **Claude Code**, **Codex**, **Antigravity**, **Cursor**, **GitHub Copilot**, and any agent supporting the [`agentskills.io`](https://agentskills.io) open specification.

---

## Quick Install

### Via `skills` CLI (All Compatible Agents — Recommended)

```bash
# Install a specific skill
npx skills add 801p/skills --skill cicd-fast-finops

# Or install globally across agents
npx skills add 801p/skills --skill cicd-fast-finops -g
```

### Via Claude Code Native Plugin Marketplace

```bash
/plugin marketplace add 801p/skills
/plugin install cicd-fast-finops@801p-skills
```

---

## Available Skills

| Skill | Focus | Key Capabilities | Deep Dive |
|---|---|---|---|
| [`cicd-fast-finops`](./skills/cicd-fast-finops/SKILL.md) | CI/CD Performance, FinOps, Security & Slack | Measure-first profiling, TypeScript 7 (`tsgo`) parity checks, decoupled Next.js + Turbopack builds, Bun cache seeding, Blacksmith single-runner vs multi-job FinOps matrix, 100% 40-char SHA pinning, `<9s` local Git hooks, and DRY live-updating Slack deploy cards | [Read Benchmark & Case Study (EN)](https://801pla.net/en/insights/ci-acceleration-tsgo-bun-turbopack) · [한국어 원문](https://801pla.net/insights/ci-acceleration-tsgo-bun-turbopack) |

---

## 한국어 안내

[801플래닛](https://801pla.net)이 실제 운영 환경에서 측정하고 검증한 **CI/CD 성능·비용 최적화, 공급망 보안, Slack 라이브 알림** 에이전트 스킬 저장소입니다.

### 한 줄 설치

```bash
# skills CLI (Claude Code, Codex, Antigravity, Cursor 공통)
npx skills add 801p/skills --skill cicd-fast-finops

# Claude Code 네이티브 마켓플레이스
/plugin marketplace add 801p/skills
/plugin install cicd-fast-finops@801p-skills
```

### `cicd-fast-finops` 스킬이 수행하는 6단계

1. **실측 감사(Audit)**: 변경 전 COLD/WARM 빌드·타입 체크·설치·러너 과금 기준선을 먼저 계측합니다.
2. **도구 가속(Zero Weakening)**: TypeScript 7(`tsgo`) 카나리 핀닝과 `tsc` 동등성 검증, `npx -y` 제거, Next.js 중복 직렬 `tsc` 분리 + Turbopack, Bun 잠금 파일 도입을 적용합니다.
3. **FinOps 러너 토폴로지**: Blacksmith/GitHub Actions 분 단위 올림 과금을 기준으로 `<40s` 워크로드는 단일 4vCPU 러너 내부 병렬(1분 과금)로 통합합니다.
4. **공급망 보안·Ruleset·로컬 훅**: 100% 40자 커밋 SHA 고정, `permissions: {}`, `persist-credentials: false`, `filter: blob:none`, `<9s` 로컬 `pre-push` 훅을 설정합니다.
5. **Slack 라이브 알림**: 의존성 없는 Node 22 스크립트(`.github/scripts/slack-notify.mjs`)로 배포 진행 단일 라이브 카드와 `main` CI 실패 알림을 붙입니다.
6. **사보타주 검증 및 전후 리포트**: 의도적 타입 오류 주입으로 Fail-Fast를 확인하고 성능·비용 전후 비교표를 보고합니다.

---

## License

[MIT](./LICENSE) © 2026 [801 Planet](https://801pla.net)
