/**
 * Сквозной путь (070 Т2, К2): чистое хранилище → первый запуск → Дом → Карта → матч (бот печати) → итог → пак → Дом → F5.
 * После перезагрузки на Доме те же звёзды «N/96», монеты и номер урока (болельщики и имя клуба случайные — не сверяем).
 * Подписи кнопок — из `src/i18n/ru`. Обходы поломок — с пометкой `// обход …` в тексте.
 */
import { expect, test, type Page } from '@playwright/test'
import { ru } from '../../src/i18n/ru'
import { probe } from '../../src/i18n/ru/probe'
import { firstRun } from './lib/firstRun'
import { playMatch, pressChar, pressPhysical } from './lib/typingBot'
import { cursorPos, openMatch, startMatch } from './lib/matchStart'

/** Сколько кнопок-звеньев цепочки «итог → пак → форма → тур» максимум (страховка от бесконечного цикла). */
const CHAIN_LIMIT = 12

/** Устойчивый прогресс с Дома: звёзды «N/96» и монеты из шапки, номер урока с главной карточки. */
async function progress(page: Page): Promise<{ stars: string; coins: string; lesson: string | null }> {
  const stars = ((await page.locator('.kb-head .st').innerText()) ?? '').replace(/[^\d/]/g, '')
  const coins = ((await page.locator('.kb-head .co').first().innerText()) ?? '').replace(/\D/g, '')
  const lessonRe = new RegExp(escapeRe(ru.home.lesson).replace('\\{n\\}', '(\\d+)').replace('\\{name\\}', '.*'))
  const lesson = ((await page.locator('body').innerText()).match(lessonRe) ?? [])[1] ?? null
  return { stars, coins, lesson }
}

const escapeRe = (x: string): string => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Малая «Карта» именно в нижнем ряду Дома, не одноимённый пункт шапки. */
const homeMapChip = (page: Page) => page.locator('.homerow').getByRole('button', { name: ru.home.mapChip, exact: true })

/** Состояние фикстуры на настоящем `/home` после полной перезагрузки (на адресе стенда переходы навигации холостые). */
async function reloadHomeFixture(page: Page, id: string, viewport: { width: number; height: number }): Promise<void> {
  await page.setViewportSize(viewport)
  await firstRun(page)
  await page.goto('./#/parent?tab=probe')
  await expect(page.getByRole('heading', { name: probe.title })).toBeVisible()
  await expect(page.locator('[data-probe=lesson] option')).not.toHaveCount(0)
  await page.locator('[data-probe=code]').fill(id)
  await page.locator('[data-probe=as-frame]').click()
  await expect(page.getByRole('status').filter({ hasText: `${probe.frameDone} ${id}` })).toBeVisible()
  await page.getByRole('link', { name: probe.go }).click()
  await expect(page).toHaveURL(/#\/home$/)
  await expect(page.locator('.homerow')).toBeVisible()
  const skip = page.getByRole('button', { name: ru.kit.skip })
  if (await skip.isVisible()) await skip.click()
  await page.reload()
  await expect(page).toHaveURL(/#\/home$/)
  await expect(page.locator('.homerow')).toBeVisible()
  if (await skip.isVisible()) await skip.click()
}

/**
 * Цепочка после итога: «Открыть» пак → «Дальше» (газета, праздник) → «Позже» (форма: Надеть/Позже; «Тур Школы ждёт»)
 * до Дома. Окна цепочки не принимают нажатие первые 400 мс (`enterDelay`), кнопка при этом уже на экране, — нажимаем
 * и ждём, что она уйдёт или адрес сменится; не ушла — нажимаем снова.
 */
async function passChain(page: Page): Promise<void> {
  const names = [ru.album.pack.open, ru.result.next, ru.album.pack.later]
  for (let step = 0; step < CHAIN_LIMIT && !page.url().includes('#/home'); step++) {
    const btn = names.map((n) => page.getByRole('button', { name: n })).reduce((a, b) => a.or(b)).first()
    await btn.waitFor({ state: 'visible', timeout: 10_000 })
    // обход: находка 070 Т2 — клик в первые 400 мс окна цепочки теряется, повторяем, пока кнопка не уйдёт
    for (let attempt = 0; attempt < 5; attempt++) {
      const url = page.url()
      try {
        await btn.click()
      } catch (error) {
        if (page.url() !== url || !(await btn.isVisible())) break
        throw error
      }
      try {
        await btn.waitFor({ state: 'hidden', timeout: 1500 })
        break
      } catch {
        if (page.url().includes('#/home') || attempt === 4) break
      }
    }
  }
  await expect(page).toHaveURL(/#\/home/)
}

/** С итога матча дальше: «Итог дня» (если предложен) и кнопка выхода с карточки; цепочку ведёт `passChain`. */
async function passResult(page: Page, exit: 'home' | 'next' | 'pack' = 'home'): Promise<void> {
  const summary = page.getByRole('button', { name: ru.day.act.summary })
  if (await summary.isVisible()) await summary.click()
  const label = exit === 'pack' ? ru.album.pack.openBtn : ru.result[exit]
  await page.getByRole('button', { name: label }).click()
}

test('4.7: справка сама один раз, пять шагов стрелками, стенд и F5 без автопоказа', async ({ page }) => {
  // Ловит: автопоказ на стенде, повтор после F5, неработающие стрелки и печать сквозь справку.
  await page.setViewportSize({ width: 1024, height: 640 })
  await firstRun(page)
  const playerKey = await page.evaluate(() => Object.keys(localStorage).find((k) => /player\.p[0-9a-f]+$/.test(k)))
  const help = page.getByRole('heading', { name: ru.handsHelp.title, exact: true })
  await page.goto('./#/match')
  await expect(help).toBeVisible()
  for (const [i, step] of ru.handsHelp.steps.entries()) {
    await expect(page.getByText(`${ru.handsHelp.step} ${i + 1} ${ru.handsHelp.of} ${ru.handsHelp.steps.length} · ${ru.handsHelp.matchPause}`, { exact: true })).toBeVisible()
    await expect(page.getByText(step.title, { exact: true })).toBeVisible()
    if (i < ru.handsHelp.steps.length - 1) await page.keyboard.press('ArrowRight')
  }
  await page.keyboard.press('ArrowLeft')
  await expect(page.getByText(ru.handsHelp.steps[3].title, { exact: true })).toBeVisible()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByText(ru.handsHelp.steps[4].title, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight])).toEqual([1024, 640])
  const firsts = await page.evaluate((key) => {
    const env = JSON.parse(localStorage.getItem(key ?? '') ?? '{}') as { sections: { seen: { data: { firsts: Record<string, string> } } } }
    return env.sections.seen.data.firsts
  }, playerKey)
  expect(firsts['match-hands']).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  await page.keyboard.press('Escape')
  await expect(help).toHaveCount(0)
  await page.reload()
  await expect(help).toHaveCount(0)
  await page.getByRole('button', { name: ru.match.intro.hands, exact: true }).click()
  await expect(help).toBeVisible()
  await page.keyboard.press('Escape')
  await startMatch(page)
  const plate = page.locator('.plate')
  const before = await plate.innerText()
  await page.getByRole('button', { name: ru.match.helpChip, exact: true }).click()
  await expect(help).toBeVisible()
  await page.keyboard.press('x')
  expect(await plate.innerText()).toBe(before)
})

test('4.7: стенд вступления не открывает первую справку', async ({ page }) => {
  await firstRun(page)
  await page.goto('./#/dev/frame/match.intro')
  await expect(page.getByRole('button', { name: new RegExp(ru.match.intro.start) })).toBeVisible()
  await expect(page.getByRole('heading', { name: ru.handsHelp.title, exact: true })).toHaveCount(0)
})

test('первый запуск → Дом → Карта → матч → итог → пак → Дом → F5', async ({ page }) => {
  const t0 = Date.now()
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))

  // чистое хранилище → Дом (комикс «Новый клуб» поверх Дома закрыт «Пропустить»): общий первый запуск
  await firstRun(page)
  // 071 Т4 (065-Р188, одно нажатие): «На матч» с Дома — Карта, езда сама и матч, второго нажатия нет
  await page.getByRole('button', { name: ru.home.go }).click()
  await expect(page).toHaveURL(/#\/map$/) // F5 в езде — Карта без езды: метка входа `?travel=1` из адреса убрана
  await expect(page).toHaveURL(/#\/match/, { timeout: 10_000 })
  await startMatch(page)

  const played = await playMatch(page, {
    secondHalf: ru.match.break.second,
    doneHash: '#/result',
    // пенальти с задачей: «Не бить» (пройти задачу бот не умеет, штрафа нет)
    onOther: async (pg) => {
      const skip = pg.getByRole('button', { name: ru.paper.skip })
      if ((await skip.count()) === 0) return false
      await skip.click()
      return true
    },
  })
  console.log('бот: знаков', played.typed, 'перерывов', played.breaks)

  await page.getByRole('button', { name: ru.day.act.summary }).click()
  await page.getByRole('button', { name: ru.result.home }).click()
  await expect(page).toHaveURL(/#\/pack/)
  await expect(page.getByRole('button', { name: ru.album.pack.open })).toBeVisible()

  await passChain(page)

  // Дом после цепочки: запоминаем устойчивое (звёзды, монеты, урок на карточке); болельщики и имя клуба — случайные, не берём
  const before = await progress(page)
  expect(before.stars).toMatch(/^\d+\/96$/)
  expect(before.lesson).not.toBeNull()
  await page.reload()
  await expect(page).toHaveURL(/#\/home/)
  // после F5 комикс «Новый клуб» поверх Дома — не обход, так задумано (показывается, пока не закрыт); пропускаем, если вернулся
  const comic = page.getByRole('button', { name: ru.kit.skip })
  if (await comic.isVisible()) await comic.click()
  await expect(page.locator('.kb-head .st')).toBeVisible()
  expect(await progress(page)).toEqual(before)

  console.log('время сценария, с:', ((Date.now() - t0) / 1000).toFixed(1))
  expect(errors).toEqual([])
})

/** Настоящий матч, доигранный ботом до первого перерыва; «Второй тайм» ещё не нажат. */
async function openBreak(page: Page): Promise<void> {
  await openMatch(page)
  await playMatch(page, {
    secondHalf: ru.match.break.second,
    doneHash: '#/result',
    stopAtBreak: true,
  })
  await expect(page.getByRole('button', { name: new RegExp(ru.match.break.second) })).toBeVisible()
}

test('4.14: ранний клик «Второй тайм» сразу ведёт в матч', async ({ page }) => {
  // Ловит: общий half2-фильтр breakMs молча отбрасывает клик мышью вместе с ранним Enter.
  await openBreak(page)
  const second = page.getByRole('button', { name: new RegExp(ru.match.break.second) })
  const board = page.locator('.board .cap.l')
  await page.keyboard.press('Enter')
  await expect(second).toBeVisible()
  await expect(board).toHaveText(ru.match.phase.break)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('heading', { name: ru.match.pause.title })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('heading', { name: ru.match.pause.title })).toHaveCount(0)
  await expect(second).toBeVisible()

  const box = await second.boundingBox()
  if (!box) throw new Error('кнопка второго тайма не найдена')
  await second.click()
  await expect(second).toHaveCount(0)
  await expect(board).toHaveText(ru.match.phase.half2)
  await expect(page.locator('.plate .row.cur .c.cur')).toBeVisible()
  // Повторный щелчок по месту исчезнувшей кнопки не должен менять фазу матча.
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await expect(board).toHaveText(ru.match.phase.half2)
})

test('4.14: удержанный Enter не запускает тайм даже после breakMs, новый Enter после паузы работает', async ({ page }) => {
  // Ловит: автоповтор запускает тайм, а пауза оставляет breakMs сдвинутым так, что новый Enter уже не проходит.
  await openBreak(page)
  const second = page.getByRole('button', { name: new RegExp(ru.match.break.second) })
  const board = page.locator('.board .cap.l')
  await second.focus()
  await expect(second).toBeFocused()
  await page.keyboard.down('Enter')
  await expect(second).toBeVisible()
  await page.waitForTimeout(5100) // breakMs истёк, но клавишу всё ещё держат: повтор не считается новым действием
  await page.keyboard.down('Enter')
  await page.keyboard.up('Enter')
  await expect(second).toBeVisible()
  await expect(board).toHaveText(ru.match.phase.break)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('heading', { name: ru.match.pause.title })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('heading', { name: ru.match.pause.title })).toHaveCount(0)
  await expect(second).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(second).toHaveCount(0)
  await expect(board).toHaveText(ru.match.phase.half2)
  await expect(page.locator('.plate .row.cur .c.cur')).toBeVisible()
})

test.describe('4.14: касание «Второй тайм»', () => {
  test.use({ hasTouch: true })

  test('идёт по общему пути клика без ожидания breakMs', async ({ page }) => {
    await page.goto('./#/dev/frame/match.break-2')
    const second = page.getByRole('button', { name: new RegExp(ru.match.break.second) })
    await expect(second).toBeVisible()
    const box = await second.boundingBox()
    if (!box) throw new Error('кнопка второго тайма не найдена')
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
    await expect(second).toHaveCount(0)
    await expect(page.locator('.board .cap.l')).toHaveText(ru.match.phase.half2)
  })
})

test('4.12: повтор пройденного текущего 13-го — итог, пак и Дом называют следующий 14-й, F5 сохраняет номера', async ({ page }) => {
  // Ловит исходную находку Д1.6: current застрял на уже пройденном 13-м — итог обещал 13-й, пак называл 12-й.
  await page.setViewportSize({ width: 1024, height: 640 })
  await firstRun(page)
  await page.goto('./#/parent?tab=probe')
  await expect(page.getByRole('heading', { name: probe.title })).toBeVisible()
  const lessons = page.locator('[data-probe=lesson]')
  await expect(lessons.locator('option')).not.toHaveCount(0)
  const label14 = (await lessons.locator('option').allTextContents()).find((o) => o.startsWith('14.'))
  if (label14 === undefined) throw new Error('нет урока 14 в списке')
  await lessons.selectOption({ label: label14 })
  await page.getByLabel(probe.todayN).fill('1')
  await page.getByRole('button', { name: probe.set, exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: probe.done })).toBeVisible()
  await page.getByRole('link', { name: probe.go }).click()
  await expect(page).toHaveURL(/#\/home$/)
  await expect(page.locator('.homerow')).toBeVisible()

  // Застрявшее сохранение разведки: 13 пройден и его пак выдан, но не показан; current ошибочно остался на 13-м.
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => /player\.p[0-9a-f]+$/.test(k))
    if (key === undefined) throw new Error('нет сохранения игрока')
    const env = JSON.parse(localStorage.getItem(key) ?? '{}') as { sections: { 'course:ru': { data: { current: string } }; album: { data: { packs: number; shown: number } } } }
    env.sections['course:ru'].data.current = 'ru.yard.eight-keys-words'
    env.sections.album.data.packs = 13
    env.sections.album.data.shown = 12
    localStorage.setItem(key, JSON.stringify(env))
  })
  await page.reload()
  await expect(page.locator('.homerow')).toBeVisible()
  await page.goto('./#/match?lesson=ru.yard.eight-keys-words')
  await startMatch(page)
  await playMatch(page, {
    secondHalf: ru.match.break.second,
    doneHash: '#/result',
    onOther: async (pg) => {
      const skip = pg.getByRole('button', { name: ru.paper.skip })
      if ((await skip.count()) === 0) return false
      await skip.click()
      return true
    },
  })

  await expect(page.locator('body')).toContainText('Завтра — урок 14')
  await passResult(page)
  await expect(page).toHaveURL(/#\/pack$/)
  const packLabel = page.locator('.pack .closed .lab')
  await expect(packLabel).toHaveText('За первый проход урока 13')
  await page.reload()
  await expect(packLabel).toHaveText('За первый проход урока 13')
  await passChain(page)
  await expect(page.locator('.gocard')).toContainText(/урок 14/i)
  await page.reload()
  await expect(page.locator('.gocard')).toContainText(/урок 14/i)

  // Повтор не выдал второй пак и не вернул прогресс на пройденный урок.
  const saved = await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => /player\.p[0-9a-f]+$/.test(k))
    const env = JSON.parse(localStorage.getItem(key ?? '') ?? '{}') as { sections: { 'course:ru': { data: { current: string } }; album: { data: { packs: number } } } }
    return { current: env.sections['course:ru'].data.current, packs: env.sections.album.data.packs }
  })
  expect(saved).toEqual({ current: 'ru.yard.test-eight', packs: 13 })
})

test('4.17: пак Кубка объяснён победой в раунде, F5 сохраняет причину, обычный пак — прежняя подпись урока', async ({ page }) => {
  // Ловит: пак после итога Кубка подписан номером урока вместо награды раунда; F5 теряет источник пака.
  await reloadHomeFixture(page, 'pack.closed', { width: 1024, height: 640 })
  const label = page.locator('.pack .closed .lab')
  await page.goto('./#/pack?source=cup')
  await expect(label).toHaveText('За первую победу в раунде Кубка')
  await page.reload()
  await expect(label).toHaveText('За первую победу в раунде Кубка')
  await page.goto('./#/pack')
  await expect(label).toHaveText(/^За первый проход урока \d+$/)
})

test('К13 4.17: Esc на закрытом → F5 на Доме → повтор без пака → кубковая подпись сохранилась', async ({ page }) => {
  // Ловит: после Esc и F5 обычный повтор ведёт на чистый `/pack`, и непоказанный кубковый пак получает подпись урока.
  await reloadHomeFixture(page, 'pack.closed', { width: 1024, height: 640 })
  const label = page.locator('.pack .closed .lab')
  await page.goto('./#/pack?source=cup')
  await expect(label).toHaveText('За первую победу в раунде Кубка')
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(/#\/home$/)
  await page.reload()
  await expect(page.locator('.homerow')).toBeVisible()

  // Повтор уже пройденного урока не выдаёт новый пак: даже после F5 на Доме цепочка обязана вернуть источник.
  await page.goto('./#/match?lesson=ru.yard.ao')
  await startMatch(page)
  await playMatch(page, {
    secondHalf: ru.match.break.second,
    doneHash: '#/result',
    onOther: async (pg) => {
      const skip = pg.getByRole('button', { name: ru.paper.skip })
      if ((await skip.count()) === 0) return false
      await skip.click()
      return true
    },
  })
  await passResult(page, 'pack')
  await expect(page).toHaveURL(/#\/pack\?source=cup$/)
  await expect(label).toHaveText('За первую победу в раунде Кубка')
  await page.reload()
  await expect(label).toHaveText('За первую победу в раунде Кубка')
  await page.getByRole('button', { name: ru.album.pack.open }).click()
  await expect(page.locator('.pack .pwrap')).toBeVisible()
  expect(await page.evaluate(() => Object.keys(sessionStorage).filter((key) => key.includes('cupPack.')))).toEqual([])
})

test('К13 4.17: в накопленной очереди кубковая подпись только у выданного сейчас пака', async ({ page }) => {
  // Ловит: обычный пак перед новым кубковым получает чужую подпись, а сам кубковый теряет её после «Дальше».
  await reloadHomeFixture(page, 'pack.closed', { width: 1024, height: 640 })
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => /player\.p[0-9a-f]+$/.test(k))
    if (key === undefined) throw new Error('нет сохранения игрока')
    const env = JSON.parse(localStorage.getItem(key) ?? '{}') as { sections: { album: { data: { shown: number } } } }
    env.sections.album.data.shown = 16 // № 17 — накопленный обычный, № 18 — выданный сейчас кубковый
    localStorage.setItem(key, JSON.stringify(env))
  })
  await page.reload() // перечитать изменённый раздел, а не оставить снимок в памяти приложения
  await expect(page.locator('.homerow')).toBeVisible()
  const label = page.locator('.pack .closed .lab')
  await page.goto('./#/pack?cupPack=18')
  await expect(label).toHaveText(/^За первый проход урока \d+$/)
  await page.reload()
  await expect(label).toHaveText(/^За первый проход урока \d+$/)
  await page.getByRole('button', { name: ru.album.pack.open }).click()
  await page.getByRole('button', { name: ru.result.next }).click()
  await expect(label).toHaveText('За первую победу в раунде Кубка')
  await page.reload()
  await expect(label).toHaveText('За первую победу в раунде Кубка')
})

test('4.4: латинская f на ожидаемой русской А — подсказка без ошибки, Ф её снимает, А продолжает ввод', async ({ page }) => {
  // Ловит: hint=layout есть в движке, но предупреждение не доходит до строки статуса матча.
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await firstRun(page)
  await page.getByRole('button', { name: ru.home.go }).click()
  await expect(page).toHaveURL(/#\/match/, { timeout: 10_000 })
  await startMatch(page)

  const cdp = await page.context().newCDPSession(page)
  const current = page.locator('.plate .row.cur .c.cur')
  const phase = page.locator('.board .cap.l')
  await expect(current).toBeVisible()

  // В разминке длинная фраза не должна вытеснять предупреждение за viewport (живой смотр 065 Т12).
  await expect(phase).toHaveText(ru.match.phase.warmup)
  await expect(current).toHaveText('а')
  const warmBefore = await cursorPos(page)
  await pressPhysical(cdp, 'f', 'KeyF')
  const hint = page.locator('.status .layout-hint')
  await expect(hint).toHaveText(ru.match.status.layout)
  await expect(hint).toBeVisible()
  for (const viewport of [{ width: 1024, height: 640 }, { width: 1920, height: 1080 }]) {
    await page.setViewportSize(viewport)
    // onResize меняет масштаб сцены после события окна: ждём именно перерисовку, не таймер.
    await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
    const box = await hint.boundingBox()
    expect(box).not.toBeNull()
    expect(box!.x).toBeGreaterThanOrEqual(0)
    expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width)
  }
  expect(await cursorPos(page)).toBe(warmBefore)
  await pressChar(cdp, 'а')
  await expect(hint).toHaveCount(0)
  await expect.poll(() => cursorPos(page)).toBe(warmBefore + 1)

  for (let i = 0; i < 200; i++) {
    const snap = await page.evaluate(() => {
      const cur = document.querySelector('.plate .row.cur .c.cur')
      const ph = document.querySelector('.board .cap.l')?.textContent?.trim() ?? ''
      if (!cur) return null
      const children = [...(cur.parentElement?.children ?? [])]
      return {
        phase: ph,
        pos: children.indexOf(cur),
        last: cur.nextElementSibling === null,
        shown: cur.classList.contains('sp') ? ' ' : (cur.textContent ?? ''),
      }
    })
    if (snap === null) break
    if (snap.phase === ru.match.phase.half1 && snap.shown === 'а' && snap.pos > 0 && !snap.last) break
    const rowHandle = await page.locator('.plate .row.cur').elementHandle()
    await pressChar(cdp, snap.shown)
    await page.waitForFunction(({ row: oldRow, pos: oldPos }) => {
      const cur = document.querySelector('.plate .row.cur .c.cur')
      if (!cur) return true
      return cur.closest('.row') !== oldRow || [...(cur.parentElement?.children ?? [])].indexOf(cur) !== oldPos
    }, { row: rowHandle, pos: snap.pos })
  }
  await expect(current).toHaveText('а')

  const before = await cursorPos(page)
  await expect(page.locator('.status .reserve .b, .status .reserve .save-dot')).toHaveCount(3)
  await pressPhysical(cdp, 'f', 'KeyF')
  await expect(hint).toHaveText(ru.match.status.layout)
  await expect(hint).toBeVisible()
  expect(await hint.evaluate((el) => getComputedStyle(el).whiteSpace)).toBe('nowrap')
  expect(await cursorPos(page)).toBe(before)
  await expect(page.locator('.status .reserve .b.off')).toHaveCount(0)

  await pressChar(cdp, 'ф')
  await expect(hint).toHaveCount(0)
  expect(await cursorPos(page)).toBe(before)
  await expect(page.locator('.status .reserve .b.off')).toHaveCount(1)

  await pressChar(cdp, 'а')
  await expect.poll(() => cursorPos(page)).toBe(before + 1)
  await expect(page.locator('.status .reserve .b.off')).toHaveCount(1)
  expect(errors).toEqual([])
})

test('Карта: «Наш двор» ведёт на Дом; «▶ играть» в окне двора — езда и матч одним нажатием (071 Т4, Г.45, Г.48)', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await firstRun(page)
  await page.getByRole('link', { name: ru.home.mapChip }).click()
  await expect(page).toHaveURL(/#\/map/)
  await page.getByRole('button', { name: new RegExp(ru.map.homeName) }).click()
  await expect(page).toHaveURL(/#\/home/)

  await page.getByRole('link', { name: ru.home.mapChip }).click()
  await expect(page).toHaveURL(/#\/map/)
  await page.getByRole('button', { name: new RegExp(ru.map.yard.replace('{street}', '.+')) }).first().click()
  await page.getByRole('button', { name: new RegExp(ru.map.play) }).click()
  await expect(page).toHaveURL(/#\/match/, { timeout: 10_000 }).catch((e: unknown) => {
    throw new Error(`${String(e)}\nошибки страницы: ${errors.join(' | ')}`)
  })
  expect(errors).toEqual([])
})

/** Матч ботом от «На матч» с Дома до итога (общее для сценариев, где матчей больше одного). */
async function playOne(page: Page): Promise<void> {
  await page.getByRole('button', { name: ru.home.go }).click()
  await expect(page).toHaveURL(/#\/match/, { timeout: 10_000 })
  await startMatch(page)
  await playMatch(page, {
    secondHalf: ru.match.break.second,
    doneHash: '#/result',
    onOther: async (pg) => {
      const skip = pg.getByRole('button', { name: ru.paper.skip })
      if ((await skip.count()) === 0) return false
      await skip.click()
      return true
    },
  })
}

test('второй матч строит ступень → итог → Дом с ростом стадиона (М4), F5 не повторяет (071 Т7, 068-Р15)', async ({ page }) => {
  test.setTimeout(180_000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))
  // рост (М4) живёт ≈ 0,9 с — опрос locator его пропускает; страница сама запоминает, что `.scene.grow` появился
  await page.addInitScript(() => {
    new MutationObserver(() => {
      if (document.querySelector('.scene.grow') !== null) sessionStorage.setItem('kk-e2e-grew', String(Number(sessionStorage.getItem('kk-e2e-grew') ?? '0') + 1))
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] })
  })
  const grew = async (): Promise<number> => Number(await page.evaluate(() => sessionStorage.getItem('kk-e2e-grew') ?? '0'))
  await firstRun(page)
  // матч 1: ступени ещё нет и не выросла — праздника нет, на Доме нет роста
  await playOne(page)
  await passResult(page)
  await passChain(page)
  expect(await grew()).toBe(0)
  // матч 2: после 2-го урока строятся «ворота» — праздник «ступень» ведёт в Дом, там играет М4
  await playOne(page)
  await passResult(page, 'pack') // «Открыть пак» при ожидающем паке ведёт в цепочку; праздник «ступень» перебивает её и ведёт на Дом (071-Р61)
  await passChain(page)
  await expect.poll(grew).toBeGreaterThan(0)
  const seen = await grew()
  await page.reload()
  await expect(page).toHaveURL(/#\/home/)
  await expect(page.locator('.kb-head .st')).toBeVisible()
  await page.waitForTimeout(1500) // дольше самого роста: повтор после F5 успел бы показаться
  expect(await grew()).toBe(seen)
  expect(errors).toEqual([])
})

for (const viewport of [{ width: 1920, height: 1080 }, { width: 1024, height: 640 }]) {
  test(`068-Р106: Дом 96/96 без Района — одна главная «На карту», малой в ряду и в Tab нет (${viewport.width})`, async ({ page }) => {
    await reloadHomeFixture(page, 'home-all.h-done', viewport)
    const chip = homeMapChip(page)
    const main = page.locator('.gocard').getByRole('button', { name: ru.home.doneAction })
    await expect(main).toBeVisible()
    // Элемента нет в DOM, а не только скрыт стилем: после главной Tab не может попасть на скрытый дубль.
    await expect(chip).toHaveCount(0)
    await main.focus()
    await page.keyboard.press('Tab')
    expect(await page.evaluate(() => document.activeElement?.textContent?.trim())).not.toBe(ru.home.mapChip)
    await expect(page.locator('.kb-cupcard')).toBeFocused()
    await expect(page.locator('.kb-cupcard')).toHaveCSS('outline-color', 'rgb(255, 255, 255)')
    await main.click()
    await expect(page).toHaveURL(/#\/map$/)
  })
}

test('068-Р106: кадр region:true — малая «Карта» сохраняется после полной перезагрузки', async ({ page }) => {
  const id = 'home-all.kv-all-33-clean'
  await page.setViewportSize({ width: 1920, height: 1080 })
  await page.goto(`./#/dev/frame/${id}`)
  await expect(homeMapChip(page)).toBeVisible()
  await page.reload()
  await expect(homeMapChip(page)).toBeVisible()
})

for (const id of ['home.day1', 'home.final']) {
  test(`068-Р106: ${id} — малая «Карта» остаётся`, async ({ page }) => {
    await reloadHomeFixture(page, id, { width: 1920, height: 1080 })
    await expect(homeMapChip(page)).toBeVisible()
  })
}

