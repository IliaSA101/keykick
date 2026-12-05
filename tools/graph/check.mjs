// Проверка А графа вещей (пункт 0.4; docs/analysis/2026-11-20-org/things-graph.md §3) — храповик: запретные имена и чтение
// ключа source вне readers против docs/graph/baseline.json. Новая находка вне базы — выход 1; починенное — подсказка опустить базу.
//   node tools/graph/check.mjs            проверка
//   node tools/graph/check.mjs --update   опустить базу до текущего (новое в базу не берёт: база только опускается)
//   node tools/graph/check.mjs --init     первая база (когда файла ещё нет)
// Исключения с причиной — docs/graph/allow.json. Вещь новая или у неё новое место показа — строка в docs/graph/things.json.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { compareToBase, findIssues, validateAllow, validateThings } from './lib.mjs'
import { toPosix } from '../lib/exec.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const GRAPH = path.join(root, 'docs', 'graph')
const BASE = path.join(GRAPH, 'baseline.json')
const mode = process.argv[2] ?? ''

function die(msg) {
  console.log(`graph: ${msg}`)
  process.exit(1)
}

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) walk(p, out)
    else if (/\.(ts|vue|css|json|mjs)$/.test(e.name)) out.push(p)
  }
  return out
}

let things
let allow
try {
  things = validateThings(JSON.parse(fs.readFileSync(path.join(GRAPH, 'things.json'), 'utf8')))
  const allowFile = path.join(GRAPH, 'allow.json')
  allow = validateAllow(fs.existsSync(allowFile) ? JSON.parse(fs.readFileSync(allowFile, 'utf8')) : { allow: [] })
} catch (e) {
  die(e.message)
}

const files = walk(path.join(root, 'src')).map((p) => ({ file: toPosix(path.relative(root, p)), text: fs.readFileSync(p, 'utf8') }))
const now = findIssues(things, files, allow)
const haveBase = fs.existsSync(BASE)

if (mode === '--init') {
  if (haveBase) die('база уже есть: только --update (опускать)')
  fs.writeFileSync(BASE, `${JSON.stringify(now, null, 1)}\n`)
  console.log(`graph: база ${now.length}`)
  process.exit(0)
}
if (!haveBase) die('нет базы docs/graph/baseline.json — первый прогон: node tools/graph/check.mjs --init')

const { fresh, fixed } = compareToBase(now, JSON.parse(fs.readFileSync(BASE, 'utf8')))
if (mode === '--update') {
  if (fresh.length) die('база только опускается, а сейчас есть новые находки — сначала убери их (проверка без флага)')
  fs.writeFileSync(BASE, `${JSON.stringify(now, null, 1)}\n`)
  console.log(`graph: база опущена до ${now.length}`)
  process.exit(0)
}
if (fresh.length) {
  console.log(`graph: КРАСНЫЙ — новых находок ${fresh.length} вне базы (вещь показана или читается не из своего места; граф — docs/graph/things.json, исключение с причиной — docs/graph/allow.json):`)
  for (const f of fresh) console.log(`  ${f}`)
  process.exit(1)
}
console.log(`graph: ${things.length} вещей, находок ${now.length} (в базе ${now.length + fixed.length})${fixed.length ? ` — НИЖЕ БАЗЫ (${fixed.length}); опусти: node tools/graph/check.mjs --update` : ''}`)
