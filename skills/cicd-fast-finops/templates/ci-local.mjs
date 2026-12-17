#!/usr/bin/env node
/**
 * Reusable In-Process Parallel CI & Local Pre-Push Gate (< 9s local budget)
 * Drop into: scripts/ci-local.mjs (adapt task list to the target repository).
 *
 * Modes:
 *   --typecheck : Parallel TypeScript 7 (tsgo) typecheck across workspaces
 *   --prepush   : Fast local pre-push gate (lint + unit tests + parallel tsgo, budget <= 9s)
 *   --fast      : Full CI gate in parallel inside 1 runner (lint || unit || build)
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';

const ROOT = path.resolve(import.meta.dirname, '..');
const BIN_DIR = path.join(ROOT, 'node_modules/.bin');

function resolveBin(name) {
  const ext = process.platform === 'win32' ? '.cmd' : '';
  const candidate = path.join(BIN_DIR, name + ext);
  return fs.existsSync(candidate) ? candidate : name;
}

function runTask(label, cmd, args, { cwd = ROOT, budgetMs = null } = {}) {
  return new Promise((resolve) => {
    const t0 = performance.now();
    const child = spawn(cmd, args, { cwd, env: process.env, stdio: ['ignore', 'pipe', 'pipe'] });
    const chunks = [];
    child.stdout.on('data', (d) => chunks.push(d));
    child.stderr.on('data', (d) => chunks.push(d));
    child.on('error', (err) => {
      resolve({ label, ok: false, code: 1, ms: performance.now() - t0, budgetMs, output: err.message });
    });
    child.on('close', (code) => {
      resolve({
        label,
        ok: code === 0,
        code,
        ms: performance.now() - t0,
        budgetMs,
        output: Buffer.concat(chunks).toString('utf8'),
      });
    });
  });
}

function report(title, results, totalMs, totalBudgetMs) {
  console.log(`\n=== ${title} ===`);
  let failed = 0;
  for (const r of results) {
    const sec = `${(r.ms / 1000).toFixed(2).padStart(5)}s`;
    const budgetTag = r.budgetMs
      ? ` (budget <= ${(r.budgetMs / 1000).toFixed(1)}s${r.ms > r.budgetMs ? ' OVER!' : ''})`
      : '';
    if (r.ok) {
      console.log(`  ✅ ${r.label.padEnd(28)} ${sec}${budgetTag}`);
    } else {
      failed += 1;
      console.error(`  ❌ ${r.label.padEnd(28)} ${sec}${budgetTag}`);
      console.error(r.output.trim().slice(-1500));
    }
  }
  const totalSec = (totalMs / 1000).toFixed(2);
  const budgetNote = totalBudgetMs ? ` (budget <= ${(totalBudgetMs / 1000).toFixed(0)}s)` : '';
  console.log(`  ⚡ Wall-clock total:            ${totalSec}s${budgetNote}\n`);
  if (failed > 0) process.exit(1);
}

async function main() {
  const mode = process.argv.includes('--typecheck')
    ? 'typecheck'
    : process.argv.includes('--prepush')
      ? 'prepush'
      : 'fast';
  const tStart = performance.now();
  const tsgoBin = resolveBin('tsgo');
  const compiler = fs.existsSync(tsgoBin) ? tsgoBin : resolveBin('tsc');

  if (mode === 'typecheck') {
    const results = await Promise.all([
      runTask('typecheck:root', compiler, ['-p', 'tsconfig.json', '--noEmit'], { budgetMs: 5000 }),
    ]);
    report('Parallel Typecheck (tsgo)', results, performance.now() - tStart, 5000);
    return;
  }

  if (mode === 'prepush') {
    const results = await Promise.all([
      runTask('lint', 'npm', ['run', 'lint'], { budgetMs: 2000 }),
      runTask('test:unit', 'npm', ['run', 'test:unit'], { budgetMs: 3000 }),
      runTask('typecheck', compiler, ['-p', 'tsconfig.json', '--noEmit'], { budgetMs: 5000 }),
    ]);
    report('Local Pre-Push Gate (< 9s budget)', results, performance.now() - tStart, 9000);
    return;
  }

  const results = await Promise.all([
    runTask('lint', 'npm', ['run', 'lint'], { budgetMs: 2000 }),
    runTask('test:unit', 'npm', ['run', 'test:unit'], { budgetMs: 3000 }),
    runTask('build', 'npm', ['run', 'build'], { budgetMs: 25000 }),
  ]);
  report('Full Parallel CI Gate', results, performance.now() - tStart, 25000);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
