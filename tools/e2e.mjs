// Запуск сквозных тестов Playwright поверх кэшированной сборки `vite preview` с выносом
// временных профилей Chrome, бандла и кэшей на RAM-диск R: (Windows).
// На Linux и без R:\ собирает бандл в node_modules/.cache/pw-dist.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { runBinSync, spawnBin } from './lib/exec.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const rawArgs = process.argv.slice(2)
const noBuild = rawArgs.includes('--no-build')
const pwArgs = rawArgs.filter((a) => a !== '--no-build')
const hasRam = process.platform === 'win32' && fs.existsSync('R:\\')
const defaultDist = hasRam ? 'R:\\Temp\\pw-dist' : path.join(root, 'node_modules/.cache/pw-dist')
const envDist = process.env.PW_DIST_DIR ? path.resolve(root, process.env.PW_DIST_DIR) : null
const pwDist = envDist ?? (noBuild && fs.existsSync(path.join(root, 'dist', 'index.html')) ? path.join(root, 'dist') : defaultDist)

const RAM_DIRS = [
  'R:\\Temp\\pw-tmp',
  'R:\\Temp\\pw-out',
  'R:\\Temp\\pw-dist',
  'R:\\Temp\\chrome-cache',
  'R:\\kk-cache\\e2e',
  'R:\\kk-cache\\v8',
]

const env = { ...process.env, KK_E2E_DIST: pwDist }
if (hasRam) {
  for (const dir of RAM_DIRS) fs.mkdirSync(dir, { recursive: true })
  env.TEMP = 'R:\\Temp\\pw-tmp'
  env.TMP = 'R:\\Temp\\pw-tmp'
  env.KK_CACHE_DIR = 'R:\\kk-cache\\e2e'
  env.NODE_COMPILE_CACHE = 'R:\\kk-cache\\v8'
} else if (!noBuild) {
  fs.mkdirSync(pwDist, { recursive: true })
}

function buildStamp() {
  const head = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' })
  const st = spawnSync('git', ['status', '--porcelain', '--', 'src', 'public', 'index.html', 'vite.config.ts'], { cwd: root, encoding: 'utf8' })
  const diff = spawnSync('git', ['diff', 'HEAD', '--', 'src', 'public', 'index.html', 'vite.config.ts'], { cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 })
  if (head.status !== 0 || st.status !== 0 || diff.status !== 0) return null
  if (/(?:^|\n)\?\? /.test(st.stdout)) return null
  const h = createHash('sha256')
  h.update(`${root}\n${head.stdout}\n${st.stdout}\n${diff.stdout}`)
  return h.digest('hex')
}

const stampFile = path.join(pwDist, '.stamp')
const wantStamp = noBuild ? null : buildStamp()
const hasDist = fs.existsSync(path.join(pwDist, 'index.html'))
const reuseDist = noBuild || (wantStamp !== null && hasDist && fs.existsSync(stampFile) && fs.readFileSync(stampFile, 'utf8') === wantStamp)

let status = 1
try {
  let buildOk = reuseDist
  if (noBuild && !hasDist) {
    console.error(`Сборка не найдена в ${pwDist} (передан --no-build)`)
    buildOk = false
    status = 1
  } else if (!reuseDist) {
    const build = runBinSync('vite', ['build', '--outDir', pwDist, '--emptyOutDir'], {
      cwd: root,
      stdio: 'inherit',
      env: { ...env, VITE_KK_CHANNEL: 'next' },
    })
    buildOk = (build.status ?? 1) === 0
    if (buildOk && wantStamp !== null) fs.writeFileSync(stampFile, wantStamp, 'utf8')
    if (!buildOk) status = build.status ?? 1
  }
  if (buildOk) {
    status = await new Promise((resolve) => {
      const child = spawnBin('playwright', ['test', ...pwArgs], {
        cwd: root,
        stdio: 'inherit',
        env,
      })
      child.on('error', () => resolve(1))
      child.on('close', (code) => resolve(code ?? 1))
    })
  }
} finally {
  const cleanDirs = hasRam ? ['R:\\Temp\\pw-tmp', 'R:\\Temp\\pw-out'] : []
  for (const dir of cleanDirs) {
    try {
      fs.rmSync(dir, { recursive: true, force: true })
    } catch {
      /* занятые файлы очистятся при следующем запуске */
    }
  }
}

process.exit(status)
