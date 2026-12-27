// npm run check в две фазы на 8 ядрах (без спеки, ускорение I/O):
//   Фаза 1 (параллельно, сдвиг 200 мс): typecheck + lint + dups + unused + graph + build
//   Фаза 2: test (vitest run) + итог CHECK {json} для tools/accept.mjs
// Первый красный шаг в каноническом порядке — стоп с выводом, остальные дети Фазы 1 гасятся по PID, Фаза 2 не идёт.
// Флаги: --fast (только изменённые тесты), --serial (последовательный прогон).
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnBin, toPosix } from './lib/exec.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const win = process.platform === 'win32'
const wtSlug = path.basename(root) === 'keykick' ? 'main' : path.basename(root)
const cacheBase = process.env.KK_CACHE_DIR || (win && fs.existsSync('R:\\kk-cache') ? 'R:\\kk-cache' : path.join(root, 'node_modules', '.cache'))
const cache = path.join(cacheBase, `kk-${wtSlug}`)
fs.mkdirSync(cache, { recursive: true })

const compileCache = process.env.NODE_COMPILE_CACHE || (win && fs.existsSync('R:\\kk-cache') ? 'R:\\kk-cache\\v8' : path.join(root, 'node_modules', '.cache', 'v8'))
fs.mkdirSync(compileCache, { recursive: true })
const childEnv = {
  ...process.env,
  KK_WORKTREE_CACHE: cache,
  NODE_COMPILE_CACHE: compileCache,
  ...(win && fs.existsSync('R:\\Temp') ? { TEMP: 'R:\\Temp', TMP: 'R:\\Temp' } : {}),
}

const vitestJson = path.join(cache, 'vitest.json')
const tsArgs = ['vue-tsc', '--noEmit', '--incremental', '--tsBuildInfoFile', path.join(cache, 'vue-tsc.tsbuildinfo')]
const lintArgs = ['eslint', '.', '--concurrency=auto', '--cache', '--cache-location', path.join(cache, 'eslint'), '--max-warnings', '0']
const buildArgs = win && fs.existsSync('R:\\dist-check')
  ? ['vite', 'build', '--outDir', path.join('R:\\dist-check', wtSlug), '--emptyOutDir']
  : ['vite', 'build']

const fast = process.argv.includes('--fast')
const serial = process.argv.includes('--serial')
const changedFiles = () => {
  const out = new Set()
  const add = (args) => {
    const r = spawnSync('git', args, { cwd: root, encoding: 'utf8', env: childEnv })
    for (const f of (r.stdout || '').split(/\r?\n/).map((s) => s.trim())) {
      if (/\.(ts|vue|mjs|js)$/.test(f) && fs.existsSync(path.join(root, f))) out.add(f)
    }
  }
  add(['diff', '--name-only', 'HEAD'])
  // В копии ветки агента учитываем и уже закоммиченные правки относительно dev.
  const mb = spawnSync('git', ['merge-base', 'HEAD', 'dev'], { cwd: root, encoding: 'utf8', env: childEnv })
  if (mb.status === 0 && mb.stdout.trim()) add(['diff', '--name-only', mb.stdout.trim(), 'HEAD'])
  return [...out]
}
const hasDups = fs.existsSync(path.join(root, 'tools', 'dups-step.mjs'))
const hasGraph = fs.existsSync(path.join(root, 'docs', 'graph', 'things.json'))
const phase1 = fast
  ? [['typecheck', tsArgs], ['lint', lintArgs]]
  : [
      ['typecheck', tsArgs],
      ['lint', lintArgs],
      ...(hasDups ? [['dups', ['node', 'tools/dups-step.mjs']]] : []),
      ['unused', ['node', 'tools/knip-step.mjs']],
      ...(hasGraph ? [['graph', ['node', 'tools/graph/check.mjs']]] : []),
      ['build', buildArgs],
    ]
const fastFiles = fast ? changedFiles() : []
const testStep = fast
  ? (fastFiles.length ? ['test', ['vitest', 'related', ...fastFiles, '--run', '--reporter=dot', '--passWithNoTests']] : null)
  : ['test', ['vitest', 'run', '--reporter=dot', '--reporter=json', `--outputFile.json=${vitestJson}`]]

const BUDGET = {
  total: Number(process.env.KK_BUDGET_TOTAL) || (win ? 180 : 60),
  test: Number(process.env.KK_BUDGET_TEST) || (win ? 75 : 10),
  file: 2,
}
const sec = (ms) => Math.round(ms / 100) / 10
const fmt = (s) => String(s).replace('.', ',')
const SUMMARY = new Set(['dups', 'unused', 'graph'])

const killPid = (pid) => {
  if (!pid) return
  if (win) spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' })
  else spawnSync('kill', [String(pid)], { stdio: 'ignore' })
}

const runOne = (name, cmd, active) => new Promise((resolve) => {
  const t = Date.now()
  const opts = { cwd: root, env: childEnv, stdio: ['ignore', 'pipe', 'pipe'] }
  const child = cmd[0] === 'node' ? spawn(process.execPath, cmd.slice(1), opts) : spawnBin(cmd[0], cmd.slice(1), opts)
  active?.set(name, child)
  const out = []
  const err = []
  let done = false
  const finish = (code) => {
    if (done) return
    done = true
    active?.delete(name)
    resolve({
      name,
      status: code ?? 1,
      sec: sec(Date.now() - t),
      stdout: Buffer.concat(out).toString('utf8'),
      stderr: Buffer.concat(err).toString('utf8'),
    })
  }
  child.stdout?.on('data', (c) => out.push(c))
  child.stderr?.on('data', (c) => err.push(c))
  child.on('error', (e) => {
    err.push(Buffer.from(`${e.message}\n`))
    finish(1)
  })
  child.on('close', (code) => finish(code))
})

const failStep = (r) => {
  process.stdout.write(r.stdout + r.stderr)
  console.log(`check: КРАСНЫЙ шаг ${r.name} (${fmt(r.sec)} с)`)
  process.exit(1)
}

const printStep = (r) => {
  console.log(`${r.name} ${fmt(r.sec)} с`)
  if (SUMMARY.has(r.name) && r.stdout.trim()) console.log(`  ${r.stdout.trim().split(/\r?\n/).join('\n  ')}`)
}

const steps = {}
let tests = null
const slow = []
const t0 = Date.now()

if (serial) {
  for (const [name, cmd] of phase1) {
    const r = await runOne(name, cmd)
    steps[name] = r.sec
    if (r.status !== 0) failStep(r)
    printStep(r)
  }
} else {
  const active = new Map()
  const results = new Map()
  const timers = []
  let aborted = false
  await Promise.all(phase1.map(([name, cmd], i) => new Promise((resolve) => {
    const start = async () => {
      if (aborted) return resolve()
      const r = await runOne(name, cmd, active)
      if (!aborted) results.set(name, r)
      if (r.status !== 0 && !aborted) {
        aborted = true
        timers.forEach(clearTimeout)
        for (const [k, child] of active) if (k !== name) killPid(child.pid)
        const bad = phase1.map(([n]) => results.get(n)).find((x) => x && x.status !== 0) || r
        failStep(bad)
      }
      resolve()
    }
    if (i === 0) start()
    else timers.push(setTimeout(start, i * 200))
  })))
  for (const [name] of phase1) {
    const r = results.get(name)
    steps[name] = r.sec
    printStep(r)
  }
}

if (testStep) {
  const r = await runOne(testStep[0], testStep[1])
  steps.test = r.sec
  if (r.status !== 0) failStep(r)
  if (!fast) {
    try {
      const j = JSON.parse(fs.readFileSync(vitestJson, 'utf8'))
      tests = j.numTotalTests
      for (const f of j.testResults ?? []) {
        const s = sec((f.endTime ?? 0) - (f.startTime ?? 0))
        if (s > BUDGET.file) slow.push(`${toPosix(path.relative(root, f.name))} ${fmt(s)} с`)
      }
    } catch {
      console.log('check: не прочитан отчёт vitest — число тестов неизвестно')
    }
  }
  printStep(r)
}

const total = sec(Date.now() - t0)
if (slow.length) console.log(`предупреждение: файлы тестов дольше ${BUDGET.file} с:\n  ${slow.join('\n  ')}`)
const over = total > BUDGET.total || (steps.test ?? 0) > BUDGET.test
console.log(`check ${fmt(total)} с (бюджет ${BUDGET.total}), тестов ${tests ?? '?'}${over ? ' — ВНЕ БЮДЖЕТА' : ''}`)
console.log(`CHECK ${JSON.stringify({ total, steps, tests })}`)
