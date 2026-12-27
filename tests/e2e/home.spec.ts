/**
 * Дом: реплика тренера и ярлыки зданий (071 Т6, К. раздела 1.5): закрытая реплика не возвращается после F5; щелчок «Раздевалка» —
 * на экран Раздевалки; закрытое здание (Школа в 1-й день) не кнопка. Подписи — из `src/i18n/ru`.
 */
import { expect, test, type Page } from '@playwright/test'
import { ru } from '../../src/i18n/ru'
import { probe } from '../../src/i18n/ru/probe'
import { firstRun } from './lib/firstRun'

/** Выбранная пара бутс на диске (`album.boots` игрока); раздела нет — `undefined`. */
async function bootsOnDisk(page: Page): Promise<unknown> {
  return page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => /player\.p[0-9a-f]+$/.test(k))
    const env = key === undefined ? {} : (JSON.parse(localStorage.getItem(key) ?? '{}') as { sections?: { album?: { data: { boots?: unknown } } } })
    return env.sections?.album?.data.boots
  })
}

/** Раздел «Проверка» родителя: урок `n` (Бутсы — 30) с вещами Двора (обе пары Лавки) и чемпионский Кубок (кубковая пара) → Дом. */
async function homeAtLesson(page: Page, n: number): Promise<void> {
  await page.goto('./#/parent?tab=probe')
  await expect(page.getByRole('heading', { name: probe.title })).toBeVisible()
  const lessons = page.locator('[data-probe=lesson]')
  await expect(lessons.locator('option')).not.toHaveCount(0)
  const label = (await lessons.locator('option').allTextContents()).find((o) => o.startsWith(`${n}.`))
  if (label === undefined) throw new Error(`нет урока ${n} в списке`)
  await lessons.selectOption({ label })
  await page.locator('[data-probe=cup]').selectOption({ label: probe.cupOpt.title })
  await page.getByLabel(probe.bought).check()
  await page.getByRole('button', { name: probe.set, exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: probe.done })).toBeVisible()
  await page.getByRole('link', { name: probe.go }).click()
  await expect(page).toHaveURL(/#\/home/)
  const skip = page.getByRole('button', { name: ru.kit.skip })
  if (await skip.isVisible({ timeout: 3000 }).catch(() => false)) await skip.click()
}

test('Дом: закрыл реплику тренера → F5 → реплики нет; щелчок «Раздевалка» → /locker', async ({ page }) => {
  await firstRun(page)

  // 1-й день, урок 1: реплика «Привет! Я … твой тренер» с именем выбранного тренера
  const bubble = page.locator('.kb-bub')
  await expect(bubble).toContainText(ru.home.coach.day1.split('{name}')[0]!)
  await bubble.getByRole('button', { name: ru.kit.close }).click()
  await expect(bubble).toHaveCount(0)

  await page.reload()
  await expect(page.getByRole('button', { name: ru.home.houses.locker })).toBeVisible()
  await expect(bubble).toHaveCount(0)

  // закрытая Школа в 1-й день — не кнопка; открытая Раздевалка ведёт на свой экран
  await expect(page.getByRole('button', { name: ru.home.houses.school })).toHaveCount(0)
  await page.getByRole('button', { name: ru.home.houses.locker }).click()
  await expect(page).toHaveURL(/#\/locker/)
})

test('Раздевалка: правило частей из паков читается и не наезжает на сетку на 1024 и 1920 (071 Т42)', async ({ browser, baseURL }) => {
  if (baseURL === undefined) throw new Error('baseURL не задан')
  const errors: string[] = []
  for (const width of [1024, 1920] as const) {
    const context = await browser.newContext({ baseURL, viewport: { width, height: width === 1024 ? 640 : 1080 } })
    const page = await context.newPage()
    page.on('pageerror', (e) => errors.push(String(e)))
    await page.goto(`#/f/Э2К.${width === 1024 ? '12' : '11'}`)
    const rule = page.getByText(ru.album.locker.partsRule, { exact: true })
    await expect(rule).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    const m = await rule.evaluate((el) => {
      const stand = el.closest('.stand')
      const grid = stand?.querySelector('.g7')
      if (!stand || !grid) throw new Error('нет стенда или сетки альбома')
      const r = el.getBoundingClientRect()
      const s = stand.getBoundingClientRect()
      const g = grid.getBoundingClientRect()
      const css = getComputedStyle(el)
      return { left: r.left, right: r.right, bottom: r.bottom, standLeft: s.left, standRight: s.right, gridTop: g.top, height: el.clientHeight, lineHeight: Number.parseFloat(css.lineHeight), fontSize: Number.parseFloat(css.fontSize), overflow: el.scrollWidth - el.clientWidth }
    })
    expect(m.fontSize).toBeGreaterThanOrEqual(11)
    expect(m.height).toBeLessThanOrEqual(Math.ceil(m.lineHeight + 1))
    expect(m.overflow).toBeLessThanOrEqual(1)
    expect(m.left).toBeGreaterThanOrEqual(m.standLeft)
    expect(m.right).toBeLessThanOrEqual(m.standRight + 1)
    expect(m.bottom).toBeLessThanOrEqual(m.gridTop + 1)
    await page.screenshot({ path: `test-results/071-t42/locker-rule-${width}.png`, animations: 'disabled' })
    await context.close()
  }
  expect(errors).toEqual([])
})

test('Бутсы: Раздевалка → надеть пару → Дом: слои пары на месте, выбор переживает F5; кубковая — серебром', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await firstRun(page)

  await homeAtLesson(page, 30)

  // слои Раздевалки на Доме (под игроками): основа без бутс всегда; купленные «дворовые» на полу, «коробка» на полке; ни одной на ступеньке
  const layer = (name: string) => page.locator(`img[src*="locker-${name}"]`)
  await expect(layer('bare')).toHaveCount(1)
  await expect(layer('floor')).toHaveCount(1)
  await expect(layer('shelf')).toHaveCount(1)
  await expect(layer('floor')).not.toHaveAttribute('style', /grayscale/) // лучшая купленная — «коробка», кубковая сама не надевается

  // Раздевалка: надеваем «дворовые» — кнопка нажата, на диске запись, на Доме пара на полу как была
  await page.getByRole('button', { name: ru.home.houses.locker }).click()
  await expect(page).toHaveURL(/#\/locker/)
  const pick = (id: 'yard' | 'cup') => page.getByRole('button', { name: ru.album.locker.boots.pick.replace('{name}', ru.album.locker.boots[id]) })
  await expect(pick('yard')).toHaveAttribute('aria-pressed', 'false')
  await pick('yard').click()
  await expect(pick('yard')).toHaveAttribute('aria-pressed', 'true')
  expect(await bootsOnDisk(page)).toBe('yard')

  // кубковая: надеваем — серебро на полу Дома; F5 — выбор на месте
  await pick('cup').click()
  await expect(pick('cup')).toHaveAttribute('aria-pressed', 'true')
  await expect(pick('yard')).toHaveAttribute('aria-pressed', 'false')
  expect(await bootsOnDisk(page)).toBe('cup')
  await page.reload()
  await expect(pick('cup')).toHaveAttribute('aria-pressed', 'true')
  await page.goto('./#/home')
  await expect(page).toHaveURL(/#\/home/)
  await expect(layer('floor')).toHaveAttribute('style', /grayscale/)
  await expect(layer('shelf')).toHaveCount(1)
  expect(errors).toEqual([])
})

test('Команда на Доме: Tab и наведение — подпись игрока, щелчок — карточки игроков (071 Т9, Г.39)', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await firstRun(page)

  // урок 1: пришли А и О, контуры следующей пары (В, Л) — четыре кнопки в группе «Команда», по порядку клавиатуры
  const mates = page.getByRole('group', { name: ru.cup.screen.colTeam }).getByRole('button')
  await expect(mates).toHaveCount(4)
  await mates.first().focus()
  await expect(page.getByText(ru.home.team.soon.split('{keys}')[0]!)).toBeVisible() // контур: «Придёт с буквами В и Л»
  await page.keyboard.press('Tab')
  await expect(mates.nth(1)).toBeFocused()
  await expect(page.getByText(ru.home.team.open)).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(mates.nth(2)).toBeFocused() // следующая остановка — следующий игрок

  // мышь: наведение показывает подпись (слой не перекрыт), щелчок — страница «Игроки»
  await mates.nth(1).hover()
  await expect(page.getByText(ru.home.team.key.replace('{key}', '«а»'))).toBeVisible()
  await mates.nth(1).click()
  await expect(page).toHaveURL(/#\/locker\?view=players/)
  await expect(page.getByText(ru.album.playersView.title).first()).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(/#\/home/) // пришли с Дома — Esc возвращает на Дом
  expect(errors).toEqual([])
})

const lockerFrames = [
  { code: 'Э2К.12', id: 'locker.17', width: 1024, progress: '23/96', album: '17 из 39 частей · собрано форм: 5 из 13', picked: false, worn: false, boots: 2 },
  { code: 'Э2К.13', id: 'locker.wear-0', width: 1920, progress: '24/96', album: '18 из 39 частей · собрано форм: 6 из 13', picked: true, worn: false, boots: 2 },
  { code: 'Э2К.14', id: 'locker.wear-05', width: 1920, progress: '24/96', album: '18 из 39 частей · собрано форм: 6 из 13', picked: true, worn: true, boots: 2 },
  { code: 'Э2К.16', id: 'locker.prize-ystars', width: 1920, progress: '46/96', album: '37 из 39 частей · собрано форм: 12 из 13', picked: false, worn: false, boots: 3 },
  { code: 'Э2К.17', id: 'locker.prize-ystars', width: 1024, progress: '46/96', album: '37 из 39 частей · собрано форм: 12 из 13', picked: false, worn: false, boots: 3 },
] as const

for (const frame of lockerFrames) {
  test(`Ловит: 071 Т60 ${frame.code} — принятый состав Раздевалки и действия карточки на ${frame.width}`, async ({ page }) => {
    // Ловит: wear-0 без «Изумруда», wear-05 без «Клубники», лишнее «Надеть» у надетой, потерю 14-й карточки, «Игроков», правила паков и кубковой пары без титула.
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(String(e)))
    await page.setViewportSize({ width: frame.width, height: frame.width === 1024 ? 640 : 1080 })
    await page.goto(`#/f/${frame.code}`)
    const scope = page.locator(`[data-frame="${frame.id}"] main.locker`)
    await expect(scope).toBeVisible()
    await expect(scope).toContainText(frame.progress)
    await expect(scope).toContainText(frame.album)
    await expect(scope).toContainText(ru.album.locker.partsRule)
    await expect(scope.getByRole('button', { name: ru.parent.players.title, exact: true })).toHaveCount(1)

    const cards = scope.locator('.g7 > li.kc')
    await expect(cards).toHaveCount(14)
    await expect(cards.nth(13)).toContainText(ru.album.locker.clubName)
    const wear = scope.getByRole('button', { name: ru.album.locker.wearAria, exact: true })
    const view = scope.getByRole('button', { name: frame.worn ? ru.album.locker.viewShort : ru.album.locker.view, exact: true })
    const picked = cards.filter({ has: page.getByText(frame.id === 'locker.wear-0' ? 'Изумруд' : 'Клубника', { exact: true }) })
    if (frame.picked) {
      await expect(picked).toHaveClass(/focus/)
      await expect(view).toHaveCount(1)
      await expect(wear).toHaveCount(frame.worn ? 0 : 1)
      if (frame.worn) await expect(picked).toContainText(ru.album.locker.viewShort)
    } else {
      await expect(scope.locator('li.kc.focus')).toHaveCount(0)
      await expect(view).toHaveCount(0)
      await expect(wear).toHaveCount(0)
    }

    const bootButtons = scope.getByRole('button', { name: /^Надеть бутсы:/ })
    await expect(bootButtons).toHaveCount(frame.boots)
    await expect(scope.getByRole('button', { name: `Надеть бутсы: ${ru.album.locker.boots.cup}`, exact: true })).toHaveCount(0)
    const prize = frame.id === 'locker.prize-ystars'
    // 072 Т55 Момент 2: все 4 слота бутс видны сразу; слот «за Кубок» тоже использует boots-yard.webp (на вешалке + yard + cup = 3).
    await expect(scope.locator(`img[src$="${prize ? 'boots-box' : 'boots-yard'}.webp"]`)).toHaveCount(prize ? 2 : 3)
    if (prize) await expect(scope.getByText('Жёлтые звёзды', { exact: true }).first()).toBeVisible()
    expect(errors).toEqual([])
  })
}

test('Ловит: @click.stop на KeyButton получает undefined — «Рассмотреть» не открывается, «Надеть» не меняет выбранную форму', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.setViewportSize({ width: 1024, height: 640 })
  await page.goto('#/f/Э2К.12')

  const card = (name: string) => page.locator('li.kc').filter({ has: page.getByText(name, { exact: true }) })
  const magpies = card('Сороки')
  const neighbour = card('Клубника')
  await magpies.click()
  await expect(magpies).toHaveClass(/focus/)
  await magpies.getByRole('button', { name: ru.album.locker.view }).click()
  expect(errors).toEqual([])
  const view = page.getByRole('dialog', { name: '«Сороки»' })
  await expect(view).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(view).toHaveCount(0)

  // Повторный выбор и «Надеть» тоже мышью: всплытие не должно переносить фокус на соседнюю карточку.
  await magpies.locator('.set').click()
  await magpies.getByRole('button', { name: /Надеть/ }).click()
  await expect(magpies).toHaveClass(/focus/)
  await expect(magpies).toContainText(ru.album.locker.viewShort)
  await expect(neighbour).not.toHaveClass(/focus/)
  await expect(neighbour).not.toContainText(ru.album.locker.worn)
  await expect(page.getByRole('img', { name: ru.album.locker.hangerAlt.replace('{name}', 'Сороки') })).toBeVisible()
  expect(errors).toEqual([])
})

test('Ловит: холст формы угловатый от CSS-downscale; DPR 1/2 и ресайз 1920↔1024 оставляют буфер неточным', async ({ browser, baseURL }, testInfo) => {
  test.setTimeout(240_000)
  if (baseURL === undefined) throw new Error('baseURL не задан')
  const faults: string[] = []
  for (const dpr of [1, 2]) {
    const context = await browser.newContext({ baseURL, viewport: { width: 1920, height: 1080 }, deviceScaleFactor: dpr })
    const page = await context.newPage()
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(String(e)))
    for (const width of [1920, 1024]) {
      await page.setViewportSize({ width, height: width === 1920 ? 1080 : 640 })
      const lockerCode = width === 1920 ? '11' : '12'
      await page.goto(`#/f/Э2К.${lockerCode}`)
      const prefix = testInfo.outputPath(`e2k${lockerCode}-live-${width}-dpr${dpr}`)
      const locker = await canvasProbe(page, prefix)
      for (const m of locker) faults.push(...canvasFaults(m, `${width}, DPR ${dpr}, Раздевалка`))

      const viewCode = width === 1920 ? '22' : '23'
      await page.goto(`#/f/Э2К.${viewCode}`)
      await expect(page.locator('.kv canvas.shirt')).toHaveCount(4)
      const viewPrefix = testInfo.outputPath(`e2k${viewCode}-live-${width}-dpr${dpr}`)
      const view = await canvasProbe(page, viewPrefix, '.kv')
      for (const m of view) faults.push(...canvasFaults(m, `${width}, DPR ${dpr}, форма крупно`))
    }
    await page.setViewportSize({ width: 1920, height: 1080 })
    await page.goto('#/f/Э2К.11')
    await expectCanvasSize(page)
    await page.setViewportSize({ width: 1024, height: 640 })
    await expectCanvasSize(page)
    await page.screenshot({ path: testInfo.outputPath(`e2k12-resized-live-1024-dpr${dpr}.png`), fullPage: true })
    expect(errors).toEqual([])
    await context.close()
  }
  expect(faults).toEqual([])
})

/** Ресайз без F5: ResizeObserver обязан перерисовать каждый видимый предмет в новый экранный буфер. */
async function expectCanvasSize(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    let checked = 0
    for (const c of document.querySelectorAll<HTMLCanvasElement>('main canvas.shirt')) {
      const r = c.getBoundingClientRect()
      if (r.width === 0) continue
      const g = c.getContext('2d')
      if (!g || c.width !== Math.round(r.width * devicePixelRatio) || c.height !== Math.round(r.height * devicePixelRatio) || g.imageSmoothingQuality !== 'high') return false
      let opaque = false
      for (let y = 1; y < 8; y++) for (let x = 1; x < 8; x++) {
        if (g.getImageData(Math.floor(c.width * x / 8), Math.floor(c.height * y / 8), 1, 1).data[3] !== 0) opaque = true
      }
      if (!opaque) return false
      checked++
    }
    return checked > 0
  })
}

/** Кадр «до» и эталон из тех же пикселей: качественное предуменьшение к экранному размеру, без смены источника. */
async function canvasProbe(page: Page, prefix: string, root = 'main'): Promise<Array<{ width: number; height: number; cssWidth: number; cssHeight: number; dpr: number; smoothing: boolean; quality: string }>> {
  const canvases = page.locator(`${root} canvas.shirt:visible`)
  await expect(canvases.first()).toBeVisible()
  await page.waitForFunction((selector) => {
    for (const c of document.querySelectorAll<HTMLCanvasElement>(`${selector} canvas.shirt`)) {
      const r = c.getBoundingClientRect()
      if (r.width === 0) continue
      const g = c.getContext('2d')
      if (!g) return false
      let opaque = false
      for (let y = 1; y < 8; y++) for (let x = 1; x < 8; x++) {
        if (g.getImageData(Math.floor(c.width * x / 8), Math.floor(c.height * y / 8), 1, 1).data[3] !== 0) opaque = true
      }
      if (!opaque) return false
    }
    return true
  }, root)
  const before = await canvases.evaluateAll((items) => (items as HTMLCanvasElement[]).map((c) => {
    const r = c.getBoundingClientRect()
    const g = c.getContext('2d')
    return { width: c.width, height: c.height, cssWidth: r.width, cssHeight: r.height, dpr: devicePixelRatio, smoothing: g?.imageSmoothingEnabled ?? false, quality: g?.imageSmoothingQuality ?? 'low' }
  }))
  await page.screenshot({ path: `${prefix}-before.png`, fullPage: true })
  await canvases.evaluateAll((items) => {
    for (const c of items as HTMLCanvasElement[]) {
      const r = c.getBoundingClientRect()
      const replacement = c.cloneNode(false) as HTMLCanvasElement
      replacement.width = Math.max(1, Math.round(r.width * devicePixelRatio))
      replacement.height = Math.max(1, Math.round(r.height * devicePixelRatio))
      const g = replacement.getContext('2d')
      if (!g) continue
      g.imageSmoothingEnabled = true
      g.imageSmoothingQuality = 'high'
      g.drawImage(c, 0, 0, replacement.width, replacement.height)
      c.style.display = 'none'
      c.after(replacement)
    }
  })
  await page.screenshot({ path: `${prefix}-after.png`, fullPage: true })
  return before
}

function canvasFaults(m: { width: number; height: number; cssWidth: number; cssHeight: number; dpr: number; smoothing: boolean; quality: string }, where: string): string[] {
  const faults: string[] = []
  if (m.width !== Math.round(m.cssWidth * m.dpr)) faults.push(`${where}: ширина ${m.width}, надо ${Math.round(m.cssWidth * m.dpr)}`)
  if (m.height !== Math.round(m.cssHeight * m.dpr)) faults.push(`${where}: высота ${m.height}, надо ${Math.round(m.cssHeight * m.dpr)}`)
  if (!m.smoothing) faults.push(`${where}: сглаживание выключено`)
  if (m.quality !== 'high') faults.push(`${where}: качество ${m.quality}`)
  return faults
}
