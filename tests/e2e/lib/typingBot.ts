/**
 * Бот печати для сквозных проверок (070 Т2): читает «ожидаемые знаки» со строки набора на экране матча
 * (подсвеченная клетка `.plate .row.cur .c.cur` и всё правее неё в строке) и жмёт их настоящими событиями браузера —
 * как ребёнок, без доступа к состоянию игры. Ничего не ждёт по таймеру: на каждый шаг — событие страницы.
 */
import { readFileSync } from 'node:fs'
import type { CDPSession, Page } from '@playwright/test'
import { findChar, parseKeymap } from '../../../src/engine/typing/keymap'

/** Карта клавиатуры игры из `content/layouts` (JSON читаем файлом: раннер Playwright не берёт `import … .json` без атрибута). */
const layout = (id: string): unknown => JSON.parse(readFileSync(new URL(`../../../src/content/layouts/${id}.json`, import.meta.url), 'utf8'))
const keymap = parseKeymap({ 'jcuken-win': layout('jcuken-win'), 'qwerty-win': layout('qwerty-win') })

/**
 * Нажатие знака настоящим событием браузера (CDP `Input.dispatchKeyEvent`): у `keyboard.press` нет кириллицы,
 * а игра сверяет и `key` (знак, нижний регистр), и `code` (физическая клавиша). Код — по карте клавиатуры игры.
 * Строка набора рисуется заглавными (`MatchScene.cells`), поэтому знак приводим к нижнему регистру, Shift не нужен.
 */
function keyEvents(shown: string): Array<Parameters<CDPSession['send']>> {
  const ch = shown.toLowerCase()
  const code = ch === ' ' ? 'Space' : keymap.layouts.map((l) => findChar(keymap, l, ch)).find((h) => h !== undefined)?.key.code
  if (code === undefined) throw new Error(`в карте клавиатуры нет знака «${shown}»`)
  return physicalKeyEvents(ch, code)
}

/** События именно физической клавиши: знак можно задать независимо от её русской буквы. */
function physicalKeyEvents(key: string, code: string): Array<Parameters<CDPSession['send']>> {
  const base = { key, code, windowsVirtualKeyCode: key === ' ' ? 32 : key.toUpperCase().charCodeAt(0) }
  return [
    ['Input.dispatchKeyEvent', { type: 'keyDown', ...base, text: key }],
    ['Input.dispatchKeyEvent', { type: 'keyUp', ...base }],
  ]
}

/** Один видимый знак с его русской физической клавиши; вызывающий ждёт нужное изменение экрана. */
export async function pressChar(cdp: CDPSession, shown: string): Promise<void> {
  for (const [method, params] of keyEvents(shown)) await cdp.send(method, params)
}

/** Одна физическая клавиша с явно заданным `key`: так проверяется печать в чужой раскладке. */
export async function pressPhysical(cdp: CDPSession, key: string, code: string): Promise<void> {
  for (const [method, params] of physicalKeyEvents(key, code)) await cdp.send(method, params)
}

/** Что бот видит на экране прямо сейчас. */
export type Seen = { kind: 'chars'; chars: string[] } | { kind: 'break' } | { kind: 'done' } | { kind: 'other' }

export interface BotOptions {
  /** Подпись кнопки перерыва, которая запускает второй тайм (из `ru.match`). */
  secondHalf: string
  /** Адрес, на который матч выходит по свистку (хэш). */
  doneHash: string
  /**
   * Что делать, когда нет ни строки набора, ни перерыва, ни итога (окна, пенальти…): вернуть `true`, если действие
   * сделано и экран надо прочитать заново. Без обработчика бот ждёт, пока экран изменится.
   */
  onOther?: (page: Page) => Promise<boolean>
  /** Сколько знаков максимум (страховка от бесконечной печати при поломке). */
  limit?: number
  /** Остановиться в первом перерыве, не нажимая «Второй тайм»: сценарий проверяет ввод сам. */
  stopAtBreak?: boolean
}

/** Снимок экрана одним обращением к странице (выполняется в странице, снаружи не видна). */
function look([secondHalf, doneHash]: readonly [string, string]): Seen {
  if (location.hash.startsWith(doneHash)) return { kind: 'done' }
  const cur = document.querySelector('.plate .row.cur .c.cur')
  if (cur) {
    const cells = [...(cur.parentElement?.children ?? [])]
    const rest = cells.slice(cells.indexOf(cur))
    return { kind: 'chars', chars: rest.map((c) => (c.classList.contains('sp') ? ' ' : (c.textContent ?? ''))) }
  }
  const btn = [...document.querySelectorAll('button')].some((b) => b.getClientRects().length > 0 && (b.textContent ?? '').includes(secondHalf))
  return btn ? { kind: 'break' } : { kind: 'other' }
}

/** «Второй тайм» в перерыве: обычный клик не подчиняется клавиатурной задержке; ждём перехода без повторного нажатия. */
async function startSecondHalf(page: Page, name: string): Promise<void> {
  const btn = page.getByRole('button', { name })
  await btn.click()
  await btn.waitFor({ state: 'hidden', timeout: 1500 })
}

/** Печатает матч до итога; возвращает, сколько знаков набрано и сколько раз нажимали «Второй тайм». */
export async function playMatch(page: Page, opt: BotOptions): Promise<{ typed: number; breaks: number }> {
  const limit = opt.limit ?? 2000
  const cdp = await page.context().newCDPSession(page)
  const args = [opt.secondHalf, opt.doneHash] as const
  let typed = 0
  let breaks = 0
  for (;;) {
    const seen = await page.evaluate(look, args)
    if (seen.kind === 'done') return { typed, breaks }
    if (seen.kind === 'chars') {
      if (typed >= limit) throw new Error(`бот напечатал ${limit} знаков, а матч не кончился`)
      // остаток строки одним пакетом: события уходят по порядку, ответа на каждое не ждём
      await Promise.all(seen.chars.flatMap(keyEvents).map(([method, params]) => cdp.send(method, params)))
      typed += seen.chars.length
      continue
    }
    if (seen.kind === 'break') {
      if (opt.stopAtBreak) return { typed, breaks }
      await startSecondHalf(page, opt.secondHalf)
      breaks += 1
      continue
    } else if (opt.onOther && (await opt.onOther(page))) continue
    // Ждём любого изменения экрана: появилась строка набора, перерыв кончился или матч вышел на итог.
    await page.waitForFunction(
      ([second, done]) => {
        const hasBreakBtn = [...document.querySelectorAll('button')].some((b) => b.getClientRects().length > 0 && (b.textContent ?? '').includes(second))
        return location.hash.startsWith(done) || document.querySelector('.plate .row.cur .c.cur') !== null || hasBreakBtn
      },
      args,
      { timeout: 10_000 },
    )
  }
}
