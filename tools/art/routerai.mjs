#!/usr/bin/env node
// Генерация и правка картинок через API RouterAI (владелец 20.11: «Ключ и скрипт + адаптация хука под оба инструмента»).
// MCP RouterAI умеет только текст → картинка; правка по образцу (input_references) есть только в API — отсюда скрипт.
//
//   node tools/art/routerai.mjs check   — бесплатная проверка ключа (GET /key)
//   node tools/art/routerai.mjs image --model <id> --prompt "<текст>" --out <файл.png|.webp|.jpg> \
//        [--ref <картинка> …] [--aspect 16:9] [--resolution 2K] [--background transparent] [--seed N] [--force] \
//        [--spend "<основание: слово владельца, дата>"]
//
// Без --spend — пробный прогон: проверка ТАБУ и запроса, сеть не трогаем, денег не тратим.
// С --spend — платный запрос; цена (₽) и основание пишутся в docs/art-spend-routerai.jsonl, строку в журнал
// docs/art-pipeline.md главная добавляет руками (приёмка «по одной с разбором»).
// Ключ — ROUTERAI_API_KEY из окружения или ~/.config/keykick/routerai.env (вне репозитория, права 600). Ключ не печатаем.
// Прямой вызов API мимо скрипта запрещает проектный страж. Цены моделей — MCP RouterAI get_model (бесплатно).
import { readFileSync, writeFileSync, existsSync, appendFileSync, mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { violates } from './taboo.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const API = 'https://routerai.ru/api/v1'
const LOG = join(ROOT, 'docs/art-spend-routerai.jsonl')
const KEY_FILE = join(homedir(), '.config/keykick/routerai.env')
// Бюджет прогона (владелец 20.11: «500 рублей давай согласуем»): сумма cost_rub в журнале с BUDGET_SINCE не выше BUDGET_RUB.
const BUDGET_RUB = 500
const BUDGET_SINCE = '2026-11-20'
const MIME = { '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' }

function die(msg) {
  console.error(`routerai: ${msg}`)
  process.exit(1)
}

/** Разбор аргументов: --ключ значение, --ref повторяется, --force без значения. */
export function parseArgs(argv) {
  const [cmd, ...rest] = argv
  const o = { cmd, ref: [] }
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i]
    if (!a.startsWith('--')) die(`лишний аргумент «${a}»`)
    const k = a.slice(2)
    if (k === 'force') {
      o.force = true
      continue
    }
    const v = rest[++i]
    if (v === undefined) die(`у --${k} нет значения`)
    if (k === 'ref') o.ref.push(v)
    else o[k] = v
  }
  return o
}

function readKey() {
  if (process.env.ROUTERAI_API_KEY) return process.env.ROUTERAI_API_KEY.trim()
  if (!existsSync(KEY_FILE)) die(`нет ключа: ни ROUTERAI_API_KEY, ни файла ${KEY_FILE}`)
  const m = readFileSync(KEY_FILE, 'utf8').match(/^\s*ROUTERAI_API_KEY\s*=\s*(\S+)\s*$/m)
  if (!m) die(`в ${KEY_FILE} пустой ROUTERAI_API_KEY`)
  return m[1]
}

function dataUri(path) {
  const mime = MIME[extname(path).toLowerCase()]
  if (!mime) die(`образец ${path}: только png, webp, jpg`)
  if (!existsSync(path)) die(`образец ${path} не найден`)
  return `data:${mime};base64,${readFileSync(path).toString('base64')}`
}

/** Потрачено по журналу с начала бюджета, ₽. */
export function spentRub() {
  if (!existsSync(LOG)) return 0
  return readFileSync(LOG, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))
    .filter((r) => r.at >= BUDGET_SINCE).reduce((a, r) => a + (Number(r.cost_rub) || 0), 0)
}

/** Модели Gemini (Nano Banana) — диалоговые: идут через chat/completions, остальные — через /images. */
export const isChatModel = (model) => /^google\/gemini/.test(model)

/** Тело запроса и адрес; образцы — data URI. */
export function buildRequest(o, refs) {
  const fmt = extname(o.out).slice(1).toLowerCase().replace('jpg', 'jpeg')
  if (isChatModel(o.model)) {
    const content = [{ type: 'text', text: o.prompt }, ...refs.map((url) => ({ type: 'image_url', image_url: { url } }))]
    const image_config = { ...(o.aspect && { aspect_ratio: o.aspect }), ...(o.resolution && { image_size: o.resolution }) }
    return { url: `${API}/chat/completions`, body: { model: o.model, messages: [{ role: 'user', content }], modalities: ['image', 'text'], image_config } }
  }
  const body = { model: o.model, prompt: o.prompt, n: 1, output_format: fmt }
  if (o.aspect) body.aspect_ratio = o.aspect
  if (o.resolution) body.resolution = o.resolution
  if (o.background) body.background = o.background
  if (o.seed) body.seed = Number(o.seed)
  if (refs.length) body.input_references = refs.map((url) => ({ type: 'image_url', image_url: { url } }))
  return { url: `${API}/images`, body }
}

/** Картинка из ответа: /images — data[0].b64_json, chat — choices[0].message.images[0].image_url.url. */
export function pickImage(json) {
  const b64 = json?.data?.[0]?.b64_json
  if (b64) return Buffer.from(b64, 'base64')
  const url = json?.choices?.[0]?.message?.images?.[0]?.image_url?.url
  if (typeof url === 'string' && url.startsWith('data:')) return Buffer.from(url.slice(url.indexOf(',') + 1), 'base64')
  return null
}

async function image(o) {
  for (const k of ['model', 'prompt', 'out']) if (!o[k]) die(`нужен --${k}`)
  if (!MIME[extname(o.out).toLowerCase()]) die('--out: .png, .webp или .jpg')
  const out = resolve(o.out)
  if (existsSync(out) && !o.force) die(`${o.out} уже есть; перезаписать — --force`)
  const why = violates({ prompt: o.prompt })
  if (why)
    die(
      `ТАБУ (владелец 09.11, смягчено 11.11): ${why}. Оба цвета порознь — допишите «yellow and gold never touch blue items»; ` +
        'иначе — без жёлтого или без синего.',
    )
  const refs = o.ref.map(dataUri)
  const req = buildRequest(o, refs)
  const shown = JSON.stringify({ ...req.body, ...(refs.length && { refs: o.ref }) }, (k, v) =>
    typeof v === 'string' && v.startsWith('data:') ? '<образец>' : v,
  )
  if (!o.spend) {
    console.log(`пробный прогон, денег не тратим. ${req.url}\n${shown}\nПлатно — добавьте --spend "<основание>".`)
    return
  }
  const spent = spentRub()
  if (spent >= BUDGET_RUB) die(`бюджет ${BUDGET_RUB} ₽ с ${BUDGET_SINCE} исчерпан: потрачено ${spent} ₽ — новый бюджет только словом владельца`)
  console.log(`бюджет: потрачено ${spent} из ${BUDGET_RUB} ₽`)
  const key = readKey()
  const res = await fetch(req.url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(req.body),
  })
  const json = await res.json().catch(() => null)
  const cost = json?.usage?.cost ?? null
  const buf = res.ok ? pickImage(json) : null
  if (buf) {
    mkdirSync(dirname(out), { recursive: true })
    writeFileSync(out, buf)
  }
  const row = { at: new Date().toISOString(), model: o.model, prompt: o.prompt, refs: o.ref, out: buf ? o.out : null, cost_rub: cost, status: res.status, spend: o.spend }
  appendFileSync(LOG, JSON.stringify(row) + '\n')
  if (!res.ok) die(`ответ ${res.status}: ${JSON.stringify(json?.error ?? json).slice(0, 400)} (цена ${cost ?? '?'} ₽, записано в журнал)`)
  if (!buf) die(`в ответе нет картинки (цена ${cost ?? '?'} ₽, записано в журнал)`)
  console.log(`готово: ${o.out}, ${buf.length} байт, цена ${cost ?? '?'} ₽ (журнал docs/art-spend-routerai.jsonl)`)
}

/** Бесплатная проверка ключа: GET без генерации; печатаем только статус и числа, не ключ. */
async function check() {
  const res = await fetch(`${API}/key`, { headers: { Authorization: `Bearer ${readKey()}` } })
  const json = await res.json().catch(() => null)
  const d = json?.data ?? json ?? {}
  const pick = Object.fromEntries(Object.entries(d).filter(([k, v]) => typeof v !== 'string' || !/key|token/i.test(k)))
  console.log(`ключ: ответ ${res.status}${res.ok ? ' — принят' : ''}\n${JSON.stringify(pick).slice(0, 400)}`)
  if (!res.ok) process.exit(1)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const o = parseArgs(process.argv.slice(2))
  if (o.cmd === 'image') await image(o)
  else if (o.cmd === 'check') await check()
  else die('команды: image, check (см. начало файла)')
}
