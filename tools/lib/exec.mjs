// Кроссплатформенный запуск локальных CLI-инструментов из node_modules на Linux и Windows.
// Вызывает JS-точку входа напрямую через process.execPath без промежуточного npx/cmd.exe.
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const BIN_MAP = {
  'vue-tsc': ['vue-tsc', 'bin', 'vue-tsc.js'],
  eslint: ['eslint', 'bin', 'eslint.js'],
  jscpd: ['jscpd', 'run-jscpd.js'],
  knip: ['knip', 'bin', 'knip.js'],
  vitest: ['vitest', 'vitest.mjs'],
  vite: ['vite', 'bin', 'vite.js'],
}

/** Возвращает путь к JS-входу инструмента в node_modules (от root). */
export function resolveBin(root, name) {
  const parts = BIN_MAP[name]
  if (parts) {
    const p = path.join(root, 'node_modules', ...parts)
    if (fs.existsSync(p)) return p
  }
  return null
}

/** Синхронный запуск CLI из node_modules (или npx-фолбэк) в каталоге cwd. */
export function runBinSync(name, args, opts = {}) {
  const cwd = opts.cwd || process.cwd()
  const js = resolveBin(cwd, name)
  if (js) return spawnSync(process.execPath, [js, ...args], opts)
  const cmd = process.platform === 'win32' ? 'npx.cmd' : 'npx'
  return spawnSync(cmd, [name, ...args], { ...opts, shell: process.platform === 'win32' })
}

/** Асинхронный запуск CLI из node_modules (например, dev-сервера Vite). */
export function spawnBin(name, args, opts = {}) {
  const cwd = opts.cwd || process.cwd()
  const js = resolveBin(cwd, name)
  if (js) return spawn(process.execPath, [js, ...args], opts)
  const cmd = process.platform === 'win32' ? 'npx.cmd' : 'npx'
  return spawn(cmd, [name, ...args], { ...opts, shell: process.platform === 'win32' })
}

/** Синхронный запуск npm с учётом Windows (.cmd). */
export function runNpmSync(args, opts = {}) {
  const cmd = process.platform === 'win32' ? 'npm.cmd' : 'npm'
  return spawnSync(cmd, args, { ...opts, shell: process.platform === 'win32' })
}

/** Поиск POSIX sh (на Windows — Git Bash sh.exe, если его нет в PATH). */
export function findSh() {
  if (process.platform !== 'win32') return 'sh'
  const candidates = [
    'C:\\Program Files\\Git\\bin\\sh.exe',
    'C:\\Program Files\\Git\\usr\\bin\\sh.exe',
  ]
  for (const c of candidates) if (fs.existsSync(c)) return c
  return 'sh'
}

/** Преобразует путь к POSIX-разделителям `/` для сравнения с базами и фильтрами. */
export const toPosix = (p) => String(p).split(path.sep).join('/')

/** Общие опции Vite SSR без порта, наблюдателей и сканирования макетов на диске. */
export const ssrServerOpts = (root) => ({
  root,
  configFile: false,
  logLevel: 'error',
  appType: 'custom',
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, watch: null, hmr: false },
})
