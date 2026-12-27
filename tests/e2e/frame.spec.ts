import { existsSync } from 'node:fs'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { ru } from '../../src/i18n/ru'
import { CONFETTI_COUNT, confetti, confettiFall } from '../../src/app/result/confetti'
import { firstRun } from './lib/firstRun'

// К3 (069-Т1): кадр по ссылке `#/f/<код>` — хранилище браузера не трогает, F5 даёт тот же кадр, неизвестный код — строка.
// Раннер ставит dev-сервер (там NEXT_TOOLS включена по DEV); сборка next проверяется воротами `tools/site-gate.mjs`.

const SEED = { local: { 'keykick2-next.seed': 'как-было', other: '1' }, session: { 'keykick2-next.tab': 'p0000000001' } }

/** Всё, что видно в хранилищах вкладки: localStorage, sessionStorage, список баз IndexedDB. */
async function storages(page: Page) {
  return page.evaluate(async () => ({
    local: Object.fromEntries(Object.entries(localStorage).sort()),
    session: Object.fromEntries(Object.entries(sessionStorage).filter(([k]) => !k.startsWith('vue-router:')).sort()),
    dbs: (await indexedDB.databases()).map((d) => d.name).sort(),
  }))
}

test.beforeEach(async ({ page }) => {
  // заготовка кладётся до кода приложения, один раз: после F5 она не затирает то, что приложение могло бы дописать
  await page.addInitScript((seed) => {
    if (localStorage.getItem('seeded') !== null) return
    for (const [k, v] of Object.entries(seed.local)) localStorage.setItem(k, v)
    for (const [k, v] of Object.entries(seed.session)) sessionStorage.setItem(k, v)
    localStorage.setItem('seeded', '1')
  }, SEED)
  // любое обращение кода игры к ключам игры и к IndexedDB — в список: «не читает и не пишет» строже, чем «байт в байт»
  await page.addInitScript(() => {
    const touched: string[] = []
    ;(window as unknown as { kkTouched: string[] }).kkTouched = touched
    const proto = Storage.prototype
    const wrap = (name: 'getItem' | 'setItem' | 'removeItem') => {
      const orig = Reflect.get(proto, name) as (...a: unknown[]) => unknown
      Reflect.set(proto, name, function (this: Storage, ...args: unknown[]) {
        if (String(args[0]).startsWith('keykick')) touched.push(`${name} ${String(args[0])}`)
        return Reflect.apply(orig, this, args)
      })
    }
    wrap('getItem')
    wrap('setItem')
    wrap('removeItem')
    const idbOpen = Reflect.get(IDBFactory.prototype, 'open') as (...a: unknown[]) => unknown
    Reflect.set(IDBFactory.prototype, 'open', function (this: IDBFactory, ...args: unknown[]) {
      touched.push(`idb ${String(args[0])}`)
      return Reflect.apply(idbOpen, this, args)
    })
  })
})

test('К3 кадр по коду: хранилища до и после равны, заголовок — код и ширина', async ({ page }) => {
  // Ловит: сеанс браузера на адресе кадра (замок игрока, метка вкладки), журнал матчей в IndexedDB канала.
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('#/f/Э5.43')
  await expect(page.locator('[data-frame="cup-awards.r-replay-end"]')).toBeVisible()
  await expect(page).toHaveTitle('Э5.43 · 1920')
  await expect(page.locator('.frame-stand__note')).toHaveCount(0)
  expect(await storages(page)).toEqual({ local: { ...SEED.local, seeded: '1' }, session: SEED.session, dbs: [] })
  expect(await page.evaluate(() => (window as unknown as { kkTouched: string[] }).kkTouched)).toEqual([])
  expect(errors).toEqual([])
})

const MATCH_G7 = [
  { code: 'Э1.06', id: 'match.goal', text: ru.match.shout.goal },
  { code: 'Э1.07', id: 'match.saved', text: ru.match.shout.save },
  { code: 'Э1.08', id: 'match.conceded', text: ru.match.shout.concede },
  { code: 'Э1.09', id: 'match.decisive', text: 'Атака 3 из 3' },
  { code: 'Э1.10', id: 'match.extra', text: ru.match.phase.extra },
  { code: 'Э1.11', id: 'match.coach', text: 'лддллдллддлддллддллд' },
  { code: 'Э1.12', id: 'match.pause', text: ru.match.phase.half1 },
  { code: 'Э1.13', id: 'match.quit', text: ru.match.phase.half1 },
  { code: 'Э1.14', id: 'match.help', text: ru.match.phase.half1 },
  { code: 'Э1.22', id: 'match.result', text: ru.match.phase.result },
  { code: 'Э1.23', id: 'match.loss', text: ru.match.phase.result },
  { code: 'Э1.24', id: 'match.stuck', text: ru.match.phase.result },
  { code: 'Э1.28', id: 'match.pause-2', text: ru.match.phase.half1 },
  { code: 'Э1.32', id: 'match.result-2', text: ru.match.phase.result },
] as const

for (const item of MATCH_G7) {
  test(`К13 Г.7 ${item.code}: полная фикстура открывает ${item.id} без сбоя и служебной пометки`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.setViewportSize(item.code === 'Э1.28' || item.code === 'Э1.32' ? { width: 1024, height: 640 } : { width: 1920, height: 1080 })
    await page.goto(`#/f/${item.code}`)
    const frame = page.locator(`[data-frame="${item.id}"]`)
    await expect(frame).toBeVisible()
    await expect(frame).toContainText(item.text)
    await expect(frame.locator(item.id.startsWith('match.result') || item.id === 'match.loss' || item.id === 'match.stuck' ? '.rc' : 'main.match')).toBeVisible()
    await expect(page.locator('.frame-stand__note')).toHaveCount(0)
    await expect(page.locator('.crash-layer')).toHaveCount(0)
    expect(errors).toEqual([])
  })
}

test('К13 Г.7 Э1.06: гол 3 : 1, следующая строка, цель Л и правый средний, клавиатура и руки', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 })
  await page.goto('#/f/Э1.06')
  const frame = page.locator('[data-frame="match.goal"]')
  await expect(frame.locator('.board .score')).toHaveText('3 : 1')
  await expect(frame.locator('.shout')).toHaveText(ru.match.shout.goal)
  await expect(frame.locator('.plate')).toContainText('лаовалолавловаоллаов')
  await expect(frame.locator('.kbh.typing')).toBeVisible()
  await expect(frame.locator('.kbh.typing image')).toHaveCount(2)
  await expect(frame.locator('.kbh .key.target')).toHaveText('л')
  await expect(frame.locator('.hint')).toContainText(ru.match.status.fingers.rm)
})

test('К3 F5: тот же экран, хранилища те же', async ({ page }) => {
  await page.goto('#/f/Э5.43')
  const frame = page.locator('[data-frame="cup-awards.r-replay-end"]')
  // обёртка кадра видна раньше, чем экран внутри дорисован (ленивый чанк) — ждём текст, иначе «до» снимается пустым
  await expect(frame).toHaveText(/\S/)
  const text = await frame.innerText()
  await page.reload()
  await expect(frame).toHaveText(/\S/)
  expect(await frame.innerText()).toBe(text)
  expect(await storages(page)).toEqual({ local: { ...SEED.local, seeded: '1' }, session: SEED.session, dbs: [] })
})

test('К3 id вместо кода: тот же кадр; другая ссылка в той же вкладке — другой кадр', async ({ page }) => {
  await page.goto('#/f/cup-awards.r-replay-end')
  await expect(page.locator('[data-frame="cup-awards.r-replay-end"]')).toBeVisible()
  await page.evaluate(() => (location.hash = '#/f/home.mid'))
  await expect(page.locator('[data-frame="home.mid"]')).toBeVisible()
})

for (const viewport of [{ width: 1920, height: 1080, code: 'Э6.36' }, { width: 1024, height: 640, code: 'Э6.37' }]) {
  test(`К4 Г14: полоса дня на 68 px от нижнего края — ${viewport.width}`, async ({ page }) => {
    // Ловит: полоса уходит к самому низу вместо принятого отступа макета 44 + 24 px.
    await page.setViewportSize(viewport)
    await page.goto(`#/f/${viewport.code}`)
    const strip = await page.locator('.ds').boundingBox()
    if (!strip) throw new Error('полоса дня не найдена')
    expect(strip.y + strip.height).toBeCloseTo(viewport.height - 68, 0)
  })
}

for (const viewport of [{ width: 1920, height: 1080 }, { width: 1024, height: 640 }]) {
  test(`К4 Г11: награда Э5.28 не заходит в правую колонку — ${viewport.width}`, async ({ page }) => {
    // Ловит: «+40 монет» шире левой колонки и налезает на «тур переигрывается»; на 1024 тот же край при масштабе 1.
    await page.setViewportSize(viewport)
    await page.goto('#/dev/frame/cup-match.group-loss')
    const left = await page.locator('.cupres .l').boundingBox()
    const coins = await page.locator('.cupres .coin-line').boundingBox()
    const note = await page.locator('.cupres .r .note').boundingBox()
    if (!left || !coins || !note) throw new Error('геометрия итога не найдена')
    expect(coins.x + coins.width).toBeLessThanOrEqual(left.x + left.width + 1)
    expect(coins.x + coins.width).toBeLessThanOrEqual(note.x)
  })
}

test('К13 071-Т49 Э3.19: принятый текст промаха и значения обоих ответов', async ({ page }) => {
  // Ловит: общий текст «вот как верно» и wrongSample 4,4,25 вместо принятых 4,3,20 / 4,4,24; значения читаем из input.value.
  await page.setViewportSize({ width: 1920, height: 1080 })
  await page.goto('#/dev/frame/school-path.etalon')
  const frame = page.locator('[data-frame="school-path.etalon"]')
  await expect(frame).toContainText('Поле для мини-футбола разметили на клетки.')
  await expect(frame.getByText('✗ Не с первой попытки: верно одно поле из трёх', { exact: true })).toBeVisible()
  const columns = frame.locator('.two > div')
  for (const [column, values] of [[0, ['4', '3', '20']], [1, ['4', '4', '24']]] as const) {
    for (const [i, value] of values.entries()) await expect(columns.nth(column).locator('input').nth(i)).toHaveValue(value)
  }
})

test('К13 071-Т49: обычный промах без верных полей сохраняет общий вердикт', async ({ page }) => {
  // Ловит: частный текст Э3.19 «верно одно поле из трёх» протекает в обычную задачу с ответом 9,9,99.
  await page.goto('#/dev/frame/school-task.tour-b2')
  const fields = page.locator('.pf-fld')
  for (const [i, value] of ['9', '9', '99'].entries()) {
    await fields.nth(i).fill(value)
  }
  await page.getByRole('button', { name: new RegExp(ru.paper.go) }).click()
  await expect(page.getByText('✗ Не с первой попытки — вот как верно', { exact: true })).toBeVisible()
  await expect(page.getByText('✗ Не с первой попытки: верно одно поле из трёх', { exact: true })).toHaveCount(0)
})

test('К13 071-Т49 Э3.22: у золота пересдача без обещания выше, у серебра и бронзы подпись прежняя', async ({ page }) => {
  // Ловит: общая подпись «медаль может вырасти» возвращается под золото либо новая подпись золота протекает к другим медалям.
  await page.goto('#/dev/frame/school-path.result-gold')
  const gold = page.getByRole('button', { name: /Пересдать тур/ })
  await expect(gold).toContainText('весь тур заново · золото уже есть')
  await expect(gold).not.toContainText('медаль может вырасти')
  for (const id of ['school-path.result', 'school-path.medals']) {
    await page.goto(`#/dev/frame/${id}`)
    const retake = page.getByRole('button', { name: /Пересдать тур/ })
    await expect(retake).toContainText('весь тур заново · медаль может вырасти')
    await expect(retake).not.toContainText('золото уже есть')
  }
})

test('4.13 Школа: поле ответа получает фокус при входе, после эталона и в «Реванше»', async ({ page }) => {
  // Ловит: активен BODY, цифры не попадают в поле без мыши; повторный фокус не отнимает Tab у кнопки «Ответить».
  await page.clock.install()
  await page.goto('./#/dev/frame/school-task.tour-b2')
  const fields = page.getByRole('textbox')
  const answer = fields.first()
  await expect(answer).toBeFocused()
  for (const [i, value] of ['9', '9', '99'].entries()) {
    await page.keyboard.type(value)
    await expect(fields.nth(i)).toHaveValue(value)
    await page.keyboard.press('Tab')
  }

  const go = page.getByRole('button', { name: new RegExp(ru.paper.go) })
  await expect(go).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByText(ru.school.tour.miss)).toBeVisible()
  await page.clock.runFor(350) // Enter после эталона разрешён только через 300 мс
  await page.keyboard.press('Enter')
  await expect(answer).toBeFocused()
  await expect(answer).toHaveValue('')
  await page.keyboard.type('15')
  await expect(answer).toHaveValue('15')

  await page.goto('./#/dev/frame/school-path.result')
  await page.getByRole('button', { name: ru.school.result.revancheBtn, exact: true }).click()
  await expect(answer).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(/#\/school$/)
})

/** Подсчёт видимых пикселей и (по флагу) снимок холста конфетти игры (.fx canvas.confetti-canvas). */
async function canvasInk(page: Page, withUrl = true): Promise<{ ink: number; dataUrl: string }> {
  return page.locator('.fx canvas.confetti-canvas').evaluate((el, needUrl) => {
    const c = el as HTMLCanvasElement
    const ctx = c.getContext('2d')
    if (!ctx) throw new Error('нет 2d-контекста конфетти')
    const data = ctx.getImageData(0, 0, c.width, c.height).data
    let ink = 0
    for (let i = 3; i < data.length; i += 4) if (data[i]! > 0) ink++
    return { ink, dataUrl: needUrl ? c.toDataURL() : '' }
  }, withUrl)
}
/** Положение и видимость обрывков М2 в локальных px полосы: движение меряем на странице, не по наличию CSS. */
async function confPositions(page: Page): Promise<{ localY: number[]; opacities: number[] }> {
  return page.locator('.conf').evaluateAll((els) => {
    const parent = els[0]?.parentElement
    if (!parent) throw new Error('полоса конфетти не найдена')
    const box = parent.getBoundingClientRect()
    const scale = box.width / 740
    return {
      localY: els.map((el) => (el.getBoundingClientRect().top + el.getBoundingClientRect().height / 2 - box.top) / scale - 7),
      opacities: els.map((el) => Number(getComputedStyle(el).opacity)),
    }
  })
}
/** Конечная раскладка М2 осталась той, которую возвращает чистая функция игры. */
async function expectFinalLayout(page: Page): Promise<void> {
  const actual = await page.locator('.conf').evaluateAll((els) => els.map((el) => {
    const style = (el as HTMLElement).style
    return { left: parseFloat(style.left), top: parseFloat(style.top), transform: style.transform }
  }))
  expect(actual).toEqual(confetti().map((p) => ({ left: p.left, top: p.top, transform: `rotate(${p.rot}deg)` })))
}

test('1.10-Б: призрак ворот первого Дома подсвечивается и показывает следующую ступень', async ({ page }) => {
  // Ловит: у начальной ступени built=0 нет рамки наведения, хотя у остальных призраков стадиона она есть.
  for (const viewport of [{ width: 1920, height: 1080 }, { width: 1024, height: 640 }]) {
    await page.setViewportSize(viewport)
    await page.goto('#/f/Э2.01')
    const hit = page.locator('.home .scene .hit').first()
    await expect(hit).toBeVisible()
    const box = await hit.boundingBox()
    if (!box) throw new Error('нет рамки наведения ворот')
    const ghost = page.locator('.home .scene .ghost')
    const card = page.locator('.home .peekcard')
    const overGate = async () => page.mouse.move(box.x + box.width * 0.08, box.y + box.height * 0.55)

    await overGate()
    await expect(ghost).toHaveClass(/hover/)
    await expect(card).toBeVisible()
    await expect(card).toContainText('Ворота')
    await expect(card).toContainText('появится после урока 2')

    await page.mouse.move(0, 0)
    await expect(ghost).not.toHaveClass(/hover/)
    await expect(card).toHaveCount(0)

    await overGate()
    await expect(card).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(ghost).not.toHaveClass(/hover/)
    await expect(card).toHaveCount(0)
  }
})

test('4.20: на широком окне фон заполняет «уши», а шапка и тренер остаются внутри основной сцены', async ({ page }) => {
  // Ловит: картинка Дома стоит по центру, а тренер и «Лист лиги» уезжают в тёмные боковые полосы.
  await page.setViewportSize({ width: 1918, height: 920 })
  await page.goto('#/f/Э2.01')
  const scene = page.locator('.home .scene')
  await expect(scene).toBeVisible()
  await expect(page.locator('.home .fill')).toHaveCount(1)
  const box = async (locator: ReturnType<Page['locator']>) => {
    const b = await locator.boundingBox()
    if (!b) throw new Error('нет рамки видимого элемента')
    return b
  }
  const art = await box(scene)
  const coach = await box(page.locator('.home .kb-coach'))
  const league = await box(page.getByRole('button', { name: ru.home.leagueSheet, exact: true }))
  expect(art.x).toBeGreaterThan(100)
  expect(coach.x).toBeGreaterThanOrEqual(art.x)
  expect(league.x + league.width).toBeLessThanOrEqual(art.x + art.width + 1)
  const wideHead = await box(page.locator('.kb-top'))
  expect(wideHead.x).toBeCloseTo(0, 0)
  expect(wideHead.x + wideHead.width).toBeCloseTo(1918, 0)
  await expectInsideScene(scene, [page.locator('.kb-top .logo'), page.locator('.kb-top .kb-tools')])

  await frameShot(page, 'home.mid', { width: 2560, height: 1080 }, 'home-2560x1080-dpr1')
  await expect(scene).toBeVisible()
  await expect(page.locator('.home .fill')).toHaveCount(1)
  const ultraHead = await box(page.locator('.kb-top'))
  expect(ultraHead.x).toBeCloseTo(0, 0)
  expect(ultraHead.x + ultraHead.width).toBeCloseTo(2560, 0)
  await expectInsideScene(scene, [page.locator('.kb-top .logo'), page.locator('.kb-top .kb-tools')])

  for (const viewport of [{ width: 1920, height: 1080 }, { width: 1024, height: 640 }]) {
    await frameShot(page, 'home.mid', viewport, `home-${viewport.width}x${viewport.height}-dpr1`)
    await expect(scene).toBeVisible()
    await expect(page.locator('.home .fill')).toHaveCount(0)
    const head = await box(page.locator('.kb-top'))
    expect(head.x).toBeCloseTo(0, 0)
    expect(head.x + head.width).toBeCloseTo(viewport.width, 0)
  }
})

/** М2: слабое начало → плотный пик (~2000 мс) → спад → пустой конец (~4300 мс); обрывки долетают до низа ворот. */
async function expectConfettiFall(page: Page, seek: (ms: number) => Promise<void>, shot: (name: string) => Promise<void>): Promise<void> {
  const pieces = confetti()
  const visible = (state: { opacities: number[] }) => state.opacities.filter((opacity) => opacity > 0.5).length
  await seek(0)
  const origin = await confPositions(page)
  expect(origin.localY).toHaveLength(CONFETTI_COUNT)
  expect(origin.opacities.every((opacity) => opacity === 0)).toBe(true)
  expect(origin.localY.every((y) => Math.abs(y + 14) < 0.1)).toBe(true)

  await seek(350)
  const start = await confPositions(page)
  await shot('start')
  expect(visible(start), 'сначала слабая волна').toBeGreaterThan(0)
  expect(visible(start), 'сначала слабая волна').toBeLessThan(20)
  await seek(2000)
  const peak = await confPositions(page)
  await shot('peak')
  expect(visible(peak), 'к пику обрывков больше').toBeGreaterThan(visible(start))
  expect(peak.localY.some((y, i) => y > origin.localY[i]! + 1 && y < 210), 'в пике есть обрывки в пути').toBe(true)
  await seek(3400)
  const decay = await confPositions(page)
  await shot('decay')
  expect(visible(decay), 'к концу интенсивность спадает').toBeLessThan(visible(peak))
  expect(visible(decay), 'спад ещё виден').toBeGreaterThan(0)
  await seek(4300)
  const finish = await confPositions(page)
  await shot('end')
  expect(finish.opacities.every((opacity) => opacity === 0), 'в обычном конце нет висячих обрывков').toBe(true)
  for (const [i, p] of pieces.entries()) {
    expect(finish.localY[i]!, `обрывок ${i}: весь путь`).toBeCloseTo(p.top + confettiFall(p, i), 0)
    expect(finish.localY[i]!, `обрывок ${i}: низ ворот`).toBeGreaterThanOrEqual(209.9)
    expect(finish.localY[i]!, `обрывок ${i}: за карточкой «Победа»`).toBeLessThanOrEqual(230.1)
  }
  await expectFinalLayout(page)
}

for (const viewport of [{ width: 1920, height: 1080, code: 'Э1.22' }, { width: 1024, height: 640, code: 'Э1.32' }]) {
  test(`К13 Т10: canvas конфетти летит в цикле и очищается после ~4,2 с; reduced motion статичен — игра ${viewport.width}`, async ({ page }) => {
    // Ловит: пропажу canvas в .fx, перехват кликов, пустой цикл, зависшие обрывки после ~4,2 с и движение при reduced motion.
    await page.setViewportSize(viewport)
    await page.goto(`#/f/${viewport.code}`)
    const canvas = page.locator('.fx canvas.confetti-canvas')
    await expect(canvas).toBeVisible()
    await expect(canvas).toHaveCSS('pointer-events', 'none')
    await expect.poll(async () => (await canvasInk(page, false)).ink, { timeout: 5000 }).toBeGreaterThan(0)
    await expect.poll(async () => (await canvasInk(page, false)).ink, { timeout: 6000 }).toBe(0)

    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.reload()
    await expect(canvas).toBeVisible()
    await expect.poll(async () => (await canvasInk(page, false)).ink, { timeout: 5000 }).toBeGreaterThan(0)
    const reducedStart = await canvasInk(page)
    await page.waitForTimeout(300)
    expect(await canvasInk(page)).toEqual(reducedStart)
  })

  if (existsSync('docs/mockups/motion/m2-coins.html')) test(`К13 Т10: конфетти М2 нарастает, падает к низу ворот и исчезает; «меньше движения» статично — М2 ${viewport.width}`, async ({ page }) => {
    // Ловит: устаревшее число обрывков, обрывки в конечном кадре и неподвижность только на подписи переключателя.
    await page.setViewportSize(viewport)
    await page.goto('/keykick/docs/mockups/motion/m2-coins.html')
    await page.waitForFunction(() => (window as unknown as { moReady?: boolean }).moReady === true)
    await expect(page.locator('.conf')).toHaveCount(CONFETTI_COUNT)
    const seek = async (ms: number) => page.evaluate(async (t) => {
      ;(window as unknown as { moSeek: (time: number) => void }).moSeek(t)
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
    }, ms)
    await expectConfettiFall(page, seek, async (name) => {
      await page.screenshot({ path: `test-results/061-t10/motion-${viewport.width}-${name}.png` })
    })

    await page.evaluate(() => (window as unknown as { moReduce: (on: boolean) => void }).moReduce(true))
    await seek(0)
    const reducedStart = await confPositions(page)
    expect(reducedStart.opacities.every((opacity) => opacity === 1)).toBe(true)
    for (const [i, p] of confetti().entries()) expect(reducedStart.localY[i]!).toBeCloseTo(p.top, 3)
    await seek(4300)
    expect(await confPositions(page)).toEqual(reducedStart)
    await expectFinalLayout(page)
  })
}

/** Рамка видимого элемента: пустая выборка не должна превращать проверку компоновки в зелёный пропуск. */
async function frameBox(locator: Locator): Promise<{ x: number; y: number; width: number; height: number }> {
  await expect(locator).toBeVisible()
  const box = await locator.boundingBox()
  if (!box) throw new Error('нет рамки видимого элемента')
  return box
}

/** Интерфейс остаётся над основной картинкой, а не над размытыми боковыми полосами. */
async function expectInsideScene(scene: Locator, items: Locator[]): Promise<void> {
  const art = await frameBox(scene)
  for (const item of items) {
    const box = await frameBox(item)
    expect(box.x).toBeGreaterThanOrEqual(art.x - 1)
    expect(box.x + box.width).toBeLessThanOrEqual(art.x + art.width + 1)
  }
}

async function frameShot(page: Page, id: string, viewport: { width: number; height: number }, name: string): Promise<void> {
  await page.setViewportSize(viewport)
  await page.waitForFunction((size) => innerWidth === size.width && innerHeight === size.height, viewport)
  await page.goto(`#/dev/frame/${id}`)
  const frame = page.locator(`[data-frame="${id}"]`)
  await expect(frame).toBeVisible()
  await expect(frame).toHaveText(/\S/)
  await page.waitForFunction(() => [...document.images].every((img) => img.complete))
  const twoFrames = () => page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
  await twoFrames()
  const stable = await frameBox(frame)
  await twoFrames()
  expect(await frameBox(frame)).toEqual(stable)
  await page.screenshot({ path: `test-results/071-t19/${name}.png`, fullPage: true, animations: 'disabled' })
}

const FRAME_SIZES = [
  { width: 2560, height: 1080 },
  { width: 1920, height: 1080 },
  { width: 1024, height: 640 },
]

const LIVE_RESIZE_SCENES = [
  { area: 'Дом', id: 'home.mid', root: '.home', scene: '.home .stagebox' },
  { area: 'Карта', id: 'map.day1', root: '.mapscreen', scene: '.mapscreen .bg' },
  { area: 'Путь', id: 'path-states.day-l1', root: '.path', scene: '.path .bg' },
] as const

for (const item of LIVE_RESIZE_SCENES) {
  test(`4.22 ${item.area}: смонтированная сцена следует за resize 1024→2560→1920 без перехода и F5`, async ({ page }) => {
    // Ловит: потерю resize-подписки useStageWidth, которую скрывает повторный goto после setViewportSize.
    await page.setViewportSize(FRAME_SIZES[2]!)
    await page.goto(`#/dev/frame/${item.id}`)
    const frame = page.locator(`[data-frame="${item.id}"]`)
    await expect(frame).toBeVisible()
    await expect(frame).toHaveText(/\S/)
    const scene = page.locator(item.scene)
    await expect(scene).toBeVisible()

    // Дальше только resize: ни перехода, ни перезагрузки, чтобы экран оставался смонтированным.
    for (const viewport of [FRAME_SIZES[2]!, FRAME_SIZES[0]!, FRAME_SIZES[1]!]) {
      await page.setViewportSize(viewport)
      await page.waitForFunction((size) => innerWidth === size.width && innerHeight === size.height, viewport)
      const wide = viewport.width === 2560
      await expect(page.locator(`${item.root} .fill`)).toHaveCount(wide ? 1 : 0)
      const mask = async () => scene.evaluate((el) => getComputedStyle(el).maskImage)
      if (wide) await expect.poll(mask).toContain('48px')
      else await expect.poll(mask).toBe('none')

      const head = await frameBox(page.locator('.kb-top'))
      // 072 Т35 (Момент 2): подложка шапки всегда от края до края viewport, а логотип и кнопки справа — внутри колонны 16:9.
      expect(head.x).toBeCloseTo(0, 0)
      expect(head.x + head.width).toBeCloseTo(viewport.width, 0)
      if (wide) {
        await expectInsideScene(scene, [page.locator('.kb-top .logo'), page.locator('.kb-top .kb-tools')])
      }
    }
  })
}

for (const area of ['map', 'path', 'museum'] as const) {
  test(`4.22 ${area}: размытые «уши», мягкий край и интерфейс внутри сцены; 1920/1024 без нового слоя`, async ({ browser, baseURL }) => {
    test.setTimeout(180_000)
    if (baseURL === undefined) throw new Error('baseURL не задан')
    const id = area === 'map' ? 'map.day1' : area === 'path' ? 'path-states.day-l1' : 'museum.17'
    const root = area === 'map' ? '.mapscreen' : area === 'path' ? '.path' : '.museum'
    const sceneSelector = area === 'museum' ? `${root} > .stagebox` : `${root} .bg`
    for (const dpr of [1, 2]) {
      const context = await browser.newContext({ baseURL, viewport: FRAME_SIZES[0]!, deviceScaleFactor: dpr })
      const page = await context.newPage()
      for (const viewport of FRAME_SIZES) {
        const wide = viewport.width === 2560
        await frameShot(page, id, viewport, `${area}-${viewport.width}x${viewport.height}-dpr${dpr}`)
        const scene = page.locator(sceneSelector)
        await expect(scene).toBeVisible()
        await expect(page.locator(`${root} .fill`)).toHaveCount(wide ? 1 : 0)
        const mask = await scene.evaluate((el) => getComputedStyle(el).maskImage)
        if (wide) expect(mask).toContain('48px')
        else expect(mask).toBe('none')
        const shellHead = page.locator('.kb-top')
        const headBox = await frameBox(shellHead)
        // 072 Т35 (Момент 2): подложка .kb-top всегда от края до края, а содержимое шапки на широком окне остаётся внутри сцены.
        expect(headBox.x).toBeCloseTo(0, 0)
        expect(headBox.x + headBox.width).toBeCloseTo(viewport.width, 0)
        if (wide) {
          await expectInsideScene(scene, [page.locator('.kb-top .logo'), page.locator('.kb-top .kb-tools')])
        }
        const head = page.locator(`${root} .kb-head`)
        if (area === 'map') {
          await expectInsideScene(scene, [head, page.locator('.mapscreen .kb-coach'), page.locator('.mapscreen .gocard')])
        } else if (area === 'path') {
          await expectInsideScene(scene, [head, page.locator('.path .gocard'), page.locator('.path .hint'), page.locator('.path .scale'), page.locator('.levels .own').first()])
        } else {
          await expectInsideScene(scene, [head, page.locator('.museum .papers'), page.locator('.museum .stadium-card'), page.locator('.museum .tv')])
        }
      }

      if (dpr === 1 && area === 'map') {
        for (const [state, panel] of [['map.travel', '.kb-event'], ['map.incoming', '.kb-event'], ['map.pick', '.pickwin'], ['map.sheet-left', '.kb-modal']] as const) {
          await frameShot(page, state, FRAME_SIZES[0]!, `${state}-2560x1080-dpr1`)
          const scene = page.locator(sceneSelector)
          const panelBox = state === 'map.sheet-left' ? page.locator(panel) : page.locator(`.mapscreen ${panel}`)
          await expectInsideScene(scene, [panelBox])
          if (state === 'map.pick') await expectInsideScene(scene, [page.locator('.mapscreen .ylegend')])
          if (state === 'map.travel' || state === 'map.incoming') await expectInsideScene(scene, [page.locator('.mapscreen .bus:visible')])
        }
      }
      if (dpr === 1 && area === 'path') {
        for (const phase of ['0', '025', '05', '075', '1'] as const) {
          const entry = `path-enter.t01-${phase}`
          for (const viewport of FRAME_SIZES) {
            await frameShot(page, entry, viewport, `${entry}-${viewport.width}x${viewport.height}-dpr1`)
            await expect(page.locator('.levels .flag')).toBeVisible()
            await expect(page.locator('.levels > .zoom').first().locator('.fill')).toHaveCount(viewport.width === 2560 ? 1 : 0)
            const layer = page.locator('.entry')
            await expect(layer).toHaveCount(phase === '1' ? 0 : 1)
            if (phase === '05') expect(await page.locator('.levels > .zoom').first().evaluate((el) => getComputedStyle(el).transform)).not.toBe('none')
            if (phase === '0' || phase === '1') continue
            // Ловит: игровой слой Дома остаётся резким прямоугольником поверх Пути в промежуточных фазах.
            const mask = await layer.evaluate((el) => ({ image: getComputedStyle(el).maskImage, composite: getComputedStyle(el).maskComposite }))
            expect(mask.image.split('linear-gradient')).toHaveLength(3)
            expect(mask.composite.split(', ')).toEqual(['intersect', 'intersect'])
          }
          if (phase === '0') expect(await page.locator('.entry').evaluate((el) => getComputedStyle(el).maskImage)).toBe('none')
        }
        // Масштаб страницы Chrome: подложка остаётся тем же слоем сцены, а не отдельным резким фоном.
        await page.goto('#/dev/frame/path-states.day-l1')
        await expect(page.locator('.path .bg')).toBeVisible()
        const cdp = await context.newCDPSession(page)
        // CDP Chrome принимает увеличение; 0.66 молча ограничивает единицей, поэтому уменьшение этой оснасткой не снимается.
        for (const zoom of [1, 1.15]) {
          await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: zoom })
          expect(await page.evaluate(() => visualViewport?.scale ?? 1)).toBeCloseTo(zoom, 2)
          await page.screenshot({ path: `test-results/071-t19/path-page-zoom-${zoom}-2560x1080-dpr1.png`, fullPage: true, animations: 'disabled' })
        }
        await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 })
      }
      if (dpr === 1 && area === 'museum') {
        await frameShot(page, 'museum.gold', FRAME_SIZES[0]!, 'museum-gold-2560x1080-dpr1')
        await expectInsideScene(page.locator(sceneSelector), [page.locator('.museum .kb-head'), page.locator('.museum .tv')])
      }
      await context.close()
    }
  })
}

test('4.22 Путь: на старте и в «меньше движения» у слоя Дома нет маски (061-Р23)', async ({ page }) => {
  // Ловит: постоянную растушёвку краёв на принятом начальном кадре и виньетку при reduced motion.
  await page.clock.install()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await firstRun(page)
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000)
  await page.getByRole('navigation', { name: ru.frame.menuLabel }).getByRole('link', { name: ru.frame.menu.path, exact: true }).click()
  const layer = page.locator('.path .entry')
  await expect(layer).toBeVisible()
  expect(await layer.evaluate((el) => getComputedStyle(el).maskImage)).toBe('none')
  await page.clock.runFor(50)
  expect(await layer.evaluate((el) => getComputedStyle(el).maskImage)).toBe('none')
  await page.clock.runFor(250)
  await expect(layer).toHaveCount(0)
})

test('К3 неизвестный код: строка «no fixture», экран не падает', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('#/f/Э9.99')
  await expect(page.locator('.frame-stand__note')).toHaveText('no fixture: Э9.99')
  expect(errors).toEqual([])
})
