// Граф вещей (пункт 0.4, docs/analysis/2026-11-20-org/things-graph.md §3, проверка А): чистые функции без файлов и Vue.
// Запись вещи — docs/graph/things.json: id, source, readers, forbid, routes, frames, decisions, change (+ note).
// Находки — строки «forbid <вещь> <имя> <файл>» и «reader <вещь> <файл>»; база docs/graph/baseline.json только опускается.

const FIELDS = ['id', 'source', 'readers', 'forbid', 'routes', 'frames', 'decisions', 'change']
const WORD = '[A-Za-z0-9_$]'

/** Проверка формы записей: все поля есть, id уникальны, списки — строками. Бросает Error со списком ошибок. */
export function validateThings(things) {
  const errors = []
  const seen = new Set()
  if (!Array.isArray(things)) throw new Error('things.json: ожидался массив вещей')
  for (const t of things) {
    const id = t && typeof t.id === 'string' ? t.id : '(без id)'
    for (const f of FIELDS) if (!(f in (t ?? {}))) errors.push(`${id}: нет поля ${f}`)
    if (seen.has(id)) errors.push(`${id}: id повторяется`)
    seen.add(id)
    if (t.source !== null && typeof t.source !== 'string') errors.push(`${id}: source — строка или null`)
    for (const f of ['readers', 'forbid', 'routes', 'frames', 'decisions']) {
      if (!Array.isArray(t[f]) || t[f].some((x) => typeof x !== 'string')) errors.push(`${id}: ${f} — список строк`)
    }
    if (typeof t.change !== 'string') errors.push(`${id}: change — строка`)
  }
  if (errors.length) throw new Error(`things.json:\n  ${errors.join('\n  ')}`)
  return things
}

/** Исключения: [{thing, file, reason}] — у каждого обязательна причина. */
export function validateAllow(raw) {
  const list = raw?.allow ?? []
  const bad = list.filter((a) => !a.thing || !a.file || !String(a.reason ?? '').trim())
  if (bad.length) throw new Error(`allow.json: у исключения нужны thing, file и reason (${bad.length} без них)`)
  return list
}

/** Файл разрешён, если совпал с записью или лежит в папке (запись оканчивается на «/»). */
export function fileAllowed(file, places) {
  return places.some((p) => (p.endsWith('/') ? file.startsWith(p) : file === p))
}

/** Слово `name` в тексте как отдельный идентификатор (не часть длиннее). */
export function mentions(text, name) {
  const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`(?<!${WORD})${esc}(?!${WORD})`).test(text)
}

function placesOf(thing, allow) {
  return [...thing.readers, ...allow.filter((a) => a.thing === thing.id).map((a) => a.file)]
}

/**
 * Находки по файлам `files` ([{file, text}], пути от корня репозитория).
 * forbid: запретное имя вне разрешённых мест вещи; reader: ключ source читается в файле вне readers и исключений.
 */
export function findIssues(things, files, allow = []) {
  const out = []
  for (const t of things) {
    const places = placesOf(t, allow)
    for (const { file, text } of files) {
      if (fileAllowed(file, places)) continue
      for (const name of t.forbid) if (mentions(text, name)) out.push(`forbid ${t.id} ${name} ${file}`)
      if (t.source && mentions(text, t.source)) out.push(`reader ${t.id} ${file}`)
    }
  }
  return [...new Set(out)].sort()
}

/** Сравнение с базой: fresh — новые (красное), fixed — ушедшие из базы (базу можно опустить). */
export function compareToBase(now, base) {
  return { fresh: now.filter((x) => !base.includes(x)), fixed: base.filter((x) => !now.includes(x)) }
}
