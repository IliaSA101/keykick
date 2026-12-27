#!/usr/bin/env node
/**
 * Локальная сборка замороженной метки v0.10.1 (`--base /keykick/v1/`) в `node_modules/.cache/kk-v1-dist/`
 * с кнопкой возврата в v2 (`injectV1Bridge`), чтобы локальный dev-сервер отдавал `/keykick/v1/`.
 * Кэш `node_modules/.cache/kk-v1-dist/` не коммитится.
 */
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { injectV1Bridge } from './v1-bridge.mjs';

const TAG = 'v0.10.1';
const BASE = '/keykick/v1/';
const V2_URL = '/keykick/';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const cacheOut = join(repo, 'node_modules/.cache/kk-v1-dist');

function run(cmd, args, cwd) {
  const r = spawnSync(cmd, args, { cwd, stdio: 'inherit', shell: process.platform === 'win32' });
  if (r.status !== 0) throw new Error(`не удалось: ${cmd} ${args.join(' ')} (в ${cwd})`);
}

const isWin = process.platform === 'win32';
const tmp = isWin && existsSync('R:\\Temp')
  ? mkdtempSync(join('R:\\Temp', 'kk-v1-'))
  : mkdtempSync(join(tmpdir(), 'kk-v1-dev-'));
const wt = join(tmp, 'src');
const out = join(tmp, 'out');
let linkedModules = false;

try {
  run('git', ['-C', repo, 'worktree', 'add', '--detach', wt, TAG], repo);
  const rootModules = join(repo, 'node_modules');
  const wtModules = join(wt, 'node_modules');
  if (isWin && existsSync(rootModules)) {
    try {
      symlinkSync(rootModules, wtModules, 'junction');
      linkedModules = true;
    } catch {
      run('npm', ['ci', '--prefer-offline', '--no-audit', '--no-fund'], wt);
    }
  } else {
    run('npm', ['ci', '--prefer-offline', '--no-audit', '--no-fund'], wt);
  }
  run('npx', ['vite', 'build', '--base', BASE, '--outDir', out, '--emptyOutDir'], wt);

  const indexPath = join(out, 'index.html');
  if (!existsSync(indexPath)) throw new Error('v1 build: нет index.html');
  const html = injectV1Bridge(readFileSync(indexPath, 'utf8'), { v2Url: V2_URL });
  writeFileSync(indexPath, html, 'utf8');

  rmSync(cacheOut, { recursive: true, force: true });
  mkdirSync(dirname(cacheOut), { recursive: true });
  cpSync(out, cacheOut, { recursive: true });
  console.log(`\nv1 (${TAG}) собран в ${cacheOut} (мост → ${V2_URL})`);
} finally {
  if (linkedModules) {
    try {
      rmSync(join(wt, 'node_modules'), { force: true });
    } catch {
      /* junction мог не создаться или уже удалён */
    }
  }
  try {
    run('git', ['-C', repo, 'worktree', 'remove', '--force', wt], repo);
  } catch {
    /* временную папку уберёт rmSync ниже */
  }
  rmSync(tmp, { recursive: true, force: true });
}
