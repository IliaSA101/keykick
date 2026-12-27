// Шаг `unused` в npm run check (О9, журнал docs/design.md 20.11) — храповик knip: неиспользуемые файлы, экспорты, типы
// и зависимости src/ против tools/knip-baseline.json. Новая находка вне базы — выход 1; починенное — подсказка опустить базу.
//   node tools/knip-step.mjs            проверка
//   node tools/knip-step.mjs --update   опустить базу до текущего (новое в базу не берёт: база только опускается)
//   node tools/knip-step.mjs --init     первая база (когда файла ещё нет)
// Настройки — knip.jsonc. Намеренно оставленное — не в базу, а исключением с причиной в knip.jsonc.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { runBinSync, toPosix } from './lib/exec.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const BASE = path.join(root, 'tools', 'knip-baseline.json')
const cacheDir = process.env.KK_WORKTREE_CACHE ? path.join(process.env.KK_WORKTREE_CACHE, 'knip') : path.join(root, 'node_modules', '.cache', `knip-${path.basename(root)}`)
fs.mkdirSync(cacheDir, { recursive: true })
const mode = process.argv[2] ?? ''

const run = runBinSync('knip', ['--reporter', 'json', '--no-progress', '--cache', '--cache-location', toPosix(cacheDir)], { cwd: root, encoding: 'utf8' })
let report
try {
  report = JSON.parse(run.stdout)
} catch {
  console.log(`unused: knip не дал отчёта (код ${run.status}):\n${run.stdout}${run.stderr}`)
  process.exit(1)
}

/** Находки отчёта knip строками «вид файл имя», по порядку. */
export function itemsOf(r) {
  const out = (r.files ?? []).map((f) => `files ${f}`)
  for (const issue of r.issues ?? []) {
    for (const [kind, v] of Object.entries(issue)) {
      if (kind === 'file' || kind === 'owners') continue
      const list = Array.isArray(v) ? v : v && typeof v === 'object' ? Object.values(v).flat() : []
      for (const it of list) out.push(`${kind} ${issue.file} ${it?.name ?? it}`)
    }
  }
  return [...new Set(out)].sort()
}

const now = itemsOf(report)
if (mode === '--init') {
  if (fs.existsSync(BASE)) {
    console.log('unused: база уже есть — только --update (опускать)')
    process.exit(1)
  }
  fs.writeFileSync(BASE, JSON.stringify(now, null, 1) + '\n')
  console.log(`unused: база ${now.length}`)
  process.exit(0)
}
const base = JSON.parse(fs.readFileSync(BASE, 'utf8'))
const fresh = now.filter((x) => !base.includes(x))
const fixed = base.filter((x) => !now.includes(x))
if (fresh.length) {
  console.log(`unused: новое неиспользуемое (${fresh.length}) — удалить или подключить:\n  ${fresh.join('\n  ')}`)
  process.exit(1)
}
if (mode === '--update') {
  fs.writeFileSync(BASE, JSON.stringify(now, null, 1) + '\n')
  console.log(`unused: база ${base.length} → ${now.length}`)
} else if (fixed.length) console.log(`unused: починено ${fixed.length} из базы — node tools/knip-step.mjs --update`)
