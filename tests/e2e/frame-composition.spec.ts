import { expect, test, type Locator, type Page } from '@playwright/test'
import layout from '../../src/content/layouts/jcuken-win.json' with { type: 'json' }
import { ru } from '../../src/i18n/ru'

/** Нормализуем только пробелы: подписи клавиш остаются частью действия. */
const text = (value: string): string => value.replace(/\s+/gu, ' ').trim()

/** Русская буква → физическая клавиша: игра читает `code`, а не текущую раскладку браузера. */
function physical(letter: string): string {
  for (const [code, key] of Object.entries(layout.keys)) if ('ch' in key && key.ch[0] === letter) return code
  throw new Error(`Нет физической клавиши для ${letter}`)
}

async function openFrame(page: Page, code: string, id: string, ready: string): Promise<Locator> {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto(`#/f/${code}`)
  const frame = page.locator(`[data-frame="${id}"]`)
  await expect(frame.locator(ready).first()).toBeVisible()
  await expect(page.locator('.frame-stand__note')).toHaveCount(0)
  await expect(page.locator('.crash-layer')).toHaveCount(0)
  expect(errors).toEqual([])
  return frame
}

async function actions(scope: Locator, selector = '.btns button'): Promise<string[]> {
  return (await scope.locator(selector).allTextContents()).map(text)
}

async function assetNames(scope: Locator, selector = 'img, image, feImage'): Promise<string[]> {
  return scope.locator(selector).evaluateAll((elements) => elements.map((element) => (
    (element.getAttribute('src') ?? element.getAttribute('href') ?? '').split('/').pop() ?? ''
  )))
}

async function expectAssets(scope: Locator, expected: string[], selector = 'img, image, feImage'): Promise<void> {
  const required = new Set(expected)
  const actual = (await assetNames(scope, selector)).filter((name) => required.has(name))
  // Прочие изображения области разрешены, но каждое обязательное встречается ровно столько раз, сколько задано.
  expect(actual.sort()).toEqual([...expected].sort())
}

test('Ловит: Э2.102 — наведение на золотой двор показывает итог, превью ступени и вход в уроки', async ({ page }) => {
  // Ловит: DEV не переносит hover:1 либо общий обработчик наведения показывает только старую короткую подсказку.
  await page.setViewportSize({ width: 1024, height: 640 })
  const frame = await openFrame(page, 'Э2.102', 'map.hover-done', '.mapscreen .board')
  const card = frame.locator('.board .goldcard')
  await expect(card).toContainText('на ★★★: 2 из 2 уроков')
  await expect(card).toContainText('Золотая ступень «ворота»')
  await expect(card).toContainText('щелчок — уроки двора')
  await expectAssets(card, ['e2b-gold-1.webp'])

  // До 70 ★ (Э2.13, map.view) наведение на «на Садовой» не показывает золотую карточку (металл).
  await page.goto('#/f/Э2.13')
  await page.locator('[data-frame="map.view"]').getByRole('button', { name: /на Садовой/ }).hover()
  await expect(page.locator('.board .goldcard')).toHaveCount(0)

  // Тот же общий компонент без DEV-постановки на >= 70 ★ (96 ★ из Э2.83 → «На карту»): настоящий mouseenter/mouseleave.
  await page.goto('#/f/Э2.83')
  await page.getByRole('button', { name: 'На карту' }).click()
  const first = page.locator('.mapscreen .board').getByRole('button', { name: /на Садовой/ })
  await first.hover()
  await expect(page.locator('.board .goldcard')).toContainText('Золотая ступень «ворота»')
  await page.mouse.move(0, 0)
  await expect(page.locator('.board .goldcard')).toHaveCount(0)
})

test('Ловит: Э2.22 — открытие следующего двора раздвигает туман, ставит «новое» и называет Парковую', async ({ page }) => {
  // Ловит: fixture урока 6 остаётся обычной map.st3 либо плашка и «новое» появляются на всех кадрах с near-двором.
  await page.setViewportSize({ width: 1920, height: 1080 })
  const frame = await openFrame(page, 'Э2.22', 'map.open', '.mapscreen .board')
  await expect(frame.getByRole('status')).toContainText('Туман рассеялся! Следующий соперник — двор на Парковой')
  const next = frame.locator('.kb-place.near').filter({ hasText: 'на Парковой' })
  await expect(next).toContainText('новое')
  await expect(frame.getByRole('button', { name: /на Парковой/ })).toHaveCount(0) // следующий двор по-прежнему нельзя выбрать
  await expect(frame.locator('.board img.cloud.part')).toHaveCount(2)
  await expect(frame.locator('.gocard')).toContainText('Урок 6 · в гостях')

  await page.goto('#/f/Э2.21')
  const ordinary = page.locator('[data-frame="map.st3"]')
  await expect(ordinary.locator('.board')).toBeVisible()
  await expect(ordinary.getByText(/Туман рассеялся!/)).toHaveCount(0)
  await expect(ordinary.locator('.board img.cloud.part')).toHaveCount(0)
  await expect(ordinary.getByText('новое', { exact: true })).toHaveCount(0)
})

test('Ловит: Э2.49 — 84/96 и region:true дают «Район открыт», обе кнопки остаются', async ({ page }) => {
  // Ловит: табличка всегда берёт regionBuilding; исправление не должно включать ветку 96/96 без Района.
  await page.setViewportSize({ width: 1920, height: 1080 })
  const frame = await openFrame(page, 'Э2.49', 'home-all.k-home-sharp', 'main.home .kb-gate')
  await expect(frame.locator('.kb-gate')).toContainText(ru.home.regionOpen)
  await expect(frame.locator('.kb-gate')).not.toContainText(ru.home.regionBuilding)
  await expect(frame.locator('.kb-head')).toContainText('84/96')
  await expect(frame.locator('.gocard').getByRole('button', { name: ru.home.region })).toBeVisible()
  await expect(frame.locator('.homerow').getByRole('button', { name: ru.home.mapChip, exact: true })).toBeVisible()
})

for (const viewport of [{ width: 1920, height: 1080 }, { width: 1024, height: 640 }]) {
  test(`068-Т13-К1 Э5.43: повтор — «Победа в повторе», маленький кубок и монеты без таблицы и пака (${viewport.width})`, async ({ page }) => {
    // Ловит: старый заголовок Р61; повторный большой праздник вместо маленького кубка; потерю монет, вратаря или действий.
    await page.setViewportSize(viewport)
    const frame = await openFrame(page, 'Э5.43', 'cup-awards.r-replay-end', '.cupres')
    const card = frame.locator('.cupres')
    await expect(card.locator('h2')).toHaveText('Победа в повторе 2:1')
    await expect(card.locator('.lead')).toHaveText('Финал · «Рассвет» · двор на Яблоневой')
    await expect(card.locator('.rew')).toContainText('1140 верных → 57 монет')
    await expect(card.locator('.rew')).toContainText('+1140 болельщиков')
    await expect(card.getByText('Кубок уже твой — этот матч на монеты', { exact: true })).toHaveCount(1)
    await expect(card.locator('p')).toHaveCount(3)
    await expect(card.locator('table, .sres')).toHaveCount(0)
    await expect(card.getByText('+ пак — первая победа в раунде', { exact: true })).toHaveCount(0)
    await expect(frame.locator('.ct')).toHaveCount(0)
    expect(await actions(card)).toEqual(['ДальшеEnter', 'В Дом'])
    expect(await assetNames(card, '.rew img, .rew image')).toEqual(['coin.webp', 'coin.webp', 'coin.webp'])
    await expect(card.locator('.rew img').first()).toHaveAttribute('width', '34')
    await expectAssets(card.locator('.note'), ['cup.webp'])
    await expect(card.locator('.note img')).toHaveAttribute('width', '34')
    await expect(frame.locator('.scene > .sp')).toBeVisible()
    await expectAssets(frame.locator('.scene > .sp'), ['keeper-sad.webp', 'keeper-sad-kit.webp'])
    await expectAssets(frame, ['progress.webp', 'progress.webp', 'rassvet.webp', 'rassvet.webp'])
  })
}

test('068-Т13-К2 Э5.39: первый титул сохраняет большой праздник, кубок и ленту наград', async ({ page }) => {
  // Ловит: оформление повтора Р110 случайно применено к первому титулу Э5.39.
  const frame = await openFrame(page, 'Э5.39', 'cup-awards.r-title', '.ct')
  const title = frame.locator('.ct')
  await expect(title.locator('h1')).toHaveText('Кубок двора наш!')
  await expect(title.locator('.head p')).toHaveText('Финал 2:1 — победа над «Рассветом»')
  await expect(title.locator('.awards .tile')).toHaveCount(7)
  await expect(title.locator('.bg')).toHaveCSS('background-image', /title-key\.webp/u)
  await expectAssets(title, ['cup.webp', 'cup.webp'])
  await expect(frame.locator('.cupres')).toHaveCount(0)
  await expect(title.getByText('Кубок уже твой — этот матч на монеты', { exact: true })).toHaveCount(0)
  expect(await actions(title, '.foot button')).toEqual(['ДальшеEnter'])
})

test('К4.2 Э5.28: поражение в группе сохраняет метрики, рост, всю таблицу и переигровку', async ({ page }) => {
  const frame = await openFrame(page, 'Э5.28', 'cup-match.group-loss', '.cupres')
  const card = frame.locator('.cupres')
  await expect(card.locator('h2')).toHaveText('Не беда! 0:1')
  await expect(card.locator('.lead')).toHaveText('«Маяк» · двор на Парковой')
  await expect(card.locator('dl > div').nth(0)).toHaveText('Точность89 %')
  await expect(card.locator('dl > div').nth(1)).toHaveText('Скорость16знаков в минуту')
  await expect(card.locator('.grew-title')).toHaveText('Что выросло:')
  await expect(card.locator('.grewblk .fans')).toHaveText('+800')
  await expect(card.locator('.grewblk .coin-line')).toContainText('+40 монет')
  await expect(card.locator('.grewblk .grew')).toHaveText('Левый средний — теперь «запас»')
  await expect(card.locator('.note')).toHaveText('тур переигрывается, вылета в группе нет')
  const rows = await card.locator('tbody tr').evaluateAll((items) => items.map((row) => (
    Array.from(row.querySelectorAll('td')).map((cell) => (cell as HTMLElement).innerText.replace(/\s+/gu, ' ').trim())
  )))
  expect(rows).toEqual([
    ['1', 'Прогресс', '1 ↻', '1:1', '1'],
    ['2', 'Гранит', '1', '1:1', '1'],
    ['3', 'Маяк', '1', '0:0', '1'],
    ['4', 'Искра', '1', '0:0', '1'],
  ])
  expect(await assetNames(card, 'tbody img')).toEqual(['progress.webp', 'granit.webp', 'mayak.webp', 'iskra.webp'])
  await expectAssets(frame.locator('.scene > .sp'), ['keeper-joy.webp'])
  expect(await actions(card)).toEqual(['Переиграть сейчасEnter', 'В Дом'])
})

const CUP_PLAYING = [
  { code: 'Э5.25', id: 'cup-match.play', phase: '1-й тайм', detail: 'Атака 2 из 3', score: '1 : 0', row: 'Строка 2 из 4' },
  { code: 'Э5.29', id: 'cup-match.extra', phase: 'Доп. время', detail: '1/8 · ответный', score: '1 : 1', row: 'Строка 1 из 1' },
  { code: 'Э5.36', id: 'cup-match.final', phase: '2-й тайм', detail: 'Атака 3 из 3', score: '1 : 1', row: 'Строка 2 из 4' },
] as const

for (const item of CUP_PLAYING) {
  test(`К13 071-Т54 ${item.code}: принятая строка, позиция и вратарь обычного кубкового матча`, async ({ page }) => {
    // Ловит: строки курса вместо ROW генератора; пустые ворота; потерю цели «д» и номера строки на игровых кадрах Кубка.
    const frame = await openFrame(page, item.code, item.id, 'main.match')
    await expect(frame.locator('.board .cap.l')).toHaveText(item.phase)
    await expect(frame.locator('.board .cap.r')).toHaveText(item.detail)
    await expect(frame.locator('.board .score')).toHaveText(item.score)
    await expect(frame.locator('.plate .row.cur')).toHaveText('ждалвыладворжарапарывод')
    await expect(frame.locator('.plate .row.cur .c.cur')).toHaveText('д')
    await expect(frame.locator('.plate .row.next').nth(0)).toHaveText('ладовжалаарфыдровводы')
    await expect(frame.locator('.plate .row.next').nth(1)).toHaveText('дарыоводрадыполыплод')
    await expect(frame.locator('.status .lines')).toContainText(item.row)
    await expect(frame.locator('.kbh .key.target')).toHaveText('д')
    await expectAssets(frame.locator('.scene > .kb-keeper'), ['keeper-ready.webp', 'keeper-ready-kit.webp'])
    await expect(frame.getByRole('button', { name: ru.sound.openOn, exact: true })).toBeVisible()
  })
}

for (const item of [
  { code: 'Э5.26', id: 'cup-match.group-win', title: 'Победа 2:1 · +3 очка', keeper: 'keeper-sad.webp' },
  { code: 'Э5.27', id: 'cup-match.group-draw', title: 'Ничья 1:1 · +1 очко', keeper: 'keeper-ball.webp' },
] as const) {
  test(`К13 071-Т54 ${item.code}: итог движка, пак, монеты и вратарь по исходу`, async ({ page }) => {
    // Ловит: потерю пака за ничью (068-Р22), подмену таблицы числами макета, чужие иконки монет и исчезнувший звук/вратаря.
    const frame = await openFrame(page, item.code, item.id, '.cupres')
    const card = frame.locator('.cupres')
    await expect(card.locator('h2')).toHaveText(item.title)
    await expect(card.getByText('+ пак — первая победа в раунде', { exact: true })).toHaveCount(1)
    await expect(card.locator('tbody tr')).toHaveCount(4)
    expect(await assetNames(card.locator('.rew'), 'img')).toEqual(['coin.webp', 'coin.webp', 'coin.webp'])
    await expectAssets(frame.locator('.scene > .sp'), [item.keeper])
    await expect(frame.getByRole('button', { name: ru.sound.openOn, exact: true })).toBeVisible()
  })
}

test('К4.2 Э6.43: физминутка сохраняет окно, вымпел, два шага и нежирное примечание', async ({ page }) => {
  const frame = await openFrame(page, 'Э6.43', 'warmup.warm-far', '.wm')
  const warm = frame.locator('.wm')
  await expect(warm).toHaveRole('dialog')
  await expect(warm).toHaveAccessibleName('Физминутка')
  await expect(warm.locator('h2')).toHaveText('Физминутка')
  await expect(warm.locator('.cap')).toHaveText('вдаль, в окно')
  await expect(warm.locator('.ring b')).toHaveText('10')
  await expect(warm.locator('.step')).toHaveText('Отвернись от экрана — посмотри вдаль, в окно.')
  await expect(warm.locator('.next')).toHaveText('Дальше — встряхнуть кисти, потом матч')
  await expect(warm.locator('.note')).toHaveText('Без монет — просто отдых')
  await expect(warm.locator('.note')).toHaveCSS('font-weight', '400')
  await expect(warm.locator('.dots i')).toHaveCount(2)
  await expect(warm.locator('.dots i').first()).toHaveClass(/on/u)
  await expect(warm.locator('.dots i').last()).not.toHaveClass(/on/u)
  expect(await assetNames(warm)).toEqual(['warm-far.webp', 'pennant.webp'])
  expect(await actions(warm, 'button')).toEqual(['ПропуститьEsc'])
})

test('К4.2 Э6.36: итог дня сохраняет вырезку, булавки, события и обе кнопки', async ({ page }) => {
  const frame = await openFrame(page, 'Э6.36', 'day.strip', '.ds')
  const strip = frame.locator('.ds')
  await expect(strip).toHaveAccessibleName('Итог дня')
  await expect(strip.locator('h3')).toHaveText('Рекорд дня: 25 знаков в минуту')
  expect((await strip.locator('li').allTextContents()).map(text)).toEqual([
    'Медаль тура 10 — до Знатока Двора ещё 5',
    '+1 ★ сегодня, всего 24',
    'Пройден: урок 17 «Слова длиннее»',
  ])
  await expect(strip.locator('.tom')).toHaveText('Завтра — урок 18 · Весь ряд без «э»')
  expect(await assetNames(strip, 'img.pin')).toEqual(['stationery-1.webp', 'stationery-12.webp'])
  await expect(strip).toHaveCSS('background-image', /strip-paper\.webp/u)
  expect(await actions(strip)).toEqual(['Ещё матч', 'В ДомEnter'])
})

test('К4.2 Э2.83: пройденный Дом сохраняет 96/96, стенгазету, главную «На карту» и рекорды', async ({ page }) => {
  const frame = await openFrame(page, 'Э2.83', 'home-all.h-done', 'main.home .gocard')
  const home = frame.locator('main.home')
  await expect(home.locator('.kb-head .st')).toContainText('96/96')
  await expect(home.locator('.gocard .lk')).toContainText('Двор пройден целиком!')
  await expect(home.locator('.gocard .lk')).toContainText('Район строится — там новые соперники')
  await expect(home.locator('.gocard .where')).toHaveText('Тренировки и игры открыты — рекорды можно бить дальше')
  await expect(home.getByRole('button', { name: /Стенгазета/u })).toHaveCount(1)
  await expect(home.getByRole('button', { name: /Стенгазета/u })).toBeVisible()
  expect(await actions(home, '.gocard button')).toEqual(['На картуEnter'])
  await expect(home.locator('.homerow').getByRole('button', { name: 'Карта', exact: true })).toHaveCount(0)
})

test('К4.2 Э4.36: итог Штрафного сохраняет 2 из 5, причины промахов и знак 2 ГОЛА', async ({ page }) => {
  const frame = await openFrame(page, 'Э4.36', 'game-free.end', '.free .side .res')
  const side = frame.locator('.free .side')
  await expect(side.locator('h2')).toHaveText('Серия закончена!')
  await expect(side.locator('.res')).toHaveText('2 гола из 5 · 0:48')
  await expect(side.locator('.free-pip')).toHaveCount(5)
  await expect(side.locator('.free-pip > i')).toHaveClass(['goal', 'miss', 'goal', 'miss', 'miss'])
  expect((await side.locator('.why').allTextContents()).map(text)).toEqual(['буква', 'время', 'буква'])
  await expect(frame.getByText('РЕКОРД · 2 ГОЛА', { exact: true })).toHaveCount(1)
  await expect(side.locator('.new')).toHaveText('Новый рекорд!')
  await expect(side.locator(':scope > small')).toHaveText('Раньше рекорда не было — теперь он твой: 2 из 5 · 0:48. Монет за игры на интерес нет — награда рекорд.')
  expect(await actions(side)).toEqual(['Ещё разEnter', 'На БазуEsc'])
})

test('К4.2 Э4.24: итог Мини-футбола сохраняет 4:2 и знак 2 ПОБЕДЫ ПОДРЯД', async ({ page }) => {
  const frame = await openFrame(page, 'Э4.24', 'game-mini.end', '.mini .over')
  const over = frame.locator('.mini .over')
  await expect(over.locator('h2')).toHaveText('Победа!')
  await expect(over).toContainText('Прогресс')
  await expect(over).toContainText('4 : 2')
  await expect(over).toContainText('двор на Парковой')
  await expect(over.locator('.rr svg text')).toHaveText('РЕКОРД · 2 ПОБЕДЫ ПОДРЯД')
  await expect(over.locator('.new')).toHaveText('Новый рекорд!')
  await expect(over.locator(':scope > small')).toHaveText('Раньше рекорда не было — теперь он твой. Монет за игры на интерес нет — награда рекорд.')
  expect(await actions(over)).toEqual(['Ещё разEnter', 'На БазуEsc'])
})

for (const viewport of [{ width: 1920, height: 1080, code: 'Э4.38' }, { width: 1024, height: 640, code: 'Э4.39' }]) {
  test(`К13 071-Т58 ${viewport.code}: подсказка сектора не закрывает счёт и шкалу Вратаря`, async ({ page }) => {
    // Ловит: глобальный .nw новости растягивает span на всю панель и перекрывает «Сейвов», pips и примечание.
    await page.setViewportSize(viewport)
    const frame = await openFrame(page, viewport.code, 'game-keeper.play', 'main.keeper')
    const aim = frame.locator('.side .warn > span')
    await expect(aim).toBeVisible()
    expect((await aim.boundingBox())!.height).toBeLessThan(100)
    const savesHit = await frame.locator('.side .big').evaluate((el) => {
      const r = el.getBoundingClientRect()
      return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === el
    })
    expect(savesHit).toBe(true)
  })
}

for (const viewport of [{ width: 1920, height: 1080, code: 'Э4.50' }, { width: 1024, height: 640, code: 'Э4.51' }]) {
  test(`067-Т27 Фланг: пас крайнему выдвигает команду и вспыхивает, удар возвращает расстановку (${viewport.width})`, async ({ page }, testInfo) => {
    // Ловит: бонус есть в движке, но ребёнок не видит ни подготовки, ни её сброса; узкая сцена обрезает вспышку.
    await page.setViewportSize(viewport)
    const frame = await openFrame(page, viewport.code, 'game-mini-tactic.e4-g-mini-tactic', '.mini .pick')
    await expect(frame.locator('.card-t.sel .play')).toHaveText(ru.base.mini.tactic.items.wing.play)
    await page.waitForTimeout(350)
    await page.keyboard.press('Enter')
    const field = frame.locator('.mini .row.play .field')
    await expect(field).toBeVisible()
    const players = field.locator('svg > g.pc')
    const size = (await players.count()) / 2
    const letters = (await players.allTextContents()).slice(-size).map((letter) => letter.toLowerCase())
    const ourPos = async () => (await players.evaluateAll((items) => items.map((item) => (item as SVGGElement).style.transform))).slice(-size)
    const before = await ourPos()
    await page.keyboard.press(physical(letters[1]!)) // пас крайнему, не нападающему
    await expect(field.locator('.tactic-flash')).toHaveText(ru.base.mini.tactic.flash.wing)
    const moved = await ourPos()
    expect(moved).not.toEqual(before)
    await field.screenshot({ path: testInfo.outputPath(`mini-wing-${viewport.width}.png`) })
    await page.keyboard.press(physical(letters.at(-1)!))
    expect(await ourPos()).toEqual(moved)
    await page.keyboard.press('Space')
    await expect.poll(ourPos).toEqual(before)
  })
}

test('Момент 19 двусторонний футзал: обход блока, удар со сменой букв и живой перехват в обороне', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 })
  const frame = await openFrame(page, 'Э4.50', 'game-mini-tactic.e4-g-mini-tactic', '.mini .pick')
  await page.waitForTimeout(350)
  await page.keyboard.press('Enter')
  const field = frame.locator('.mini .row.play .field')
  await expect(field.locator('.pass-line').first()).toBeVisible()
  await expect(field.locator('.blocked-lane').first()).toBeVisible()
  const players = field.locator('svg > g.pc')
  const team = async () => (await players.allTextContents()).slice(-((await players.count()) / 2)).map((c) => c.toLowerCase())
  const letters = await team()
  await page.keyboard.press(physical(letters[1]!))
  await page.keyboard.press(physical(letters.at(-1)!))
  await expect(field.locator('.shoot-badge')).toBeVisible()
  await expect(field.locator('.shot-arrow')).toBeVisible()
  await page.keyboard.press('Space')
  await expect.poll(async () => (await team()).at(-1)).not.toBe(letters.at(-1))
  await page.waitForTimeout(1050)
  await page.keyboard.press('KeyZ')
  await expect(field.locator('.defense-banner')).toBeVisible()
  await expect(field.locator('.guard-cap')).toContainText('⚡')
  const guardLetter = ((await field.locator('.guard-cap').textContent()) ?? '').replace(/⚡|\s+/g, '').toLowerCase()
  await page.keyboard.press(physical(guardLetter))
  await expect(field.locator('.defense-banner')).toHaveCount(0)
})

test('К4.2 Э6.107: битый Миша виден в шапке страницы, а во вкладках и «Опасной зоне» только Саша', async ({ page }) => {
  const frame = await openFrame(page, 'Э6.107', 'parent.broken', '#pa-danger')
  const stuck = frame.locator('.pa-page > .pa-stuck')
  await expect(stuck).toBeInViewport()
  await expect(stuck.getByRole('status')).toHaveText('Миша — не открывается')
  expect(await actions(stuck, 'button')).toEqual([
    'Загрузить файл',
    'Начать заново',
  ])
  const danger = frame.locator('#pa-danger')
  await expect(danger).toBeInViewport()
  await expect(danger.locator('h2')).toHaveText('Опасная зона')
  expect(await actions(danger, 'button')).toEqual([
    'Начать заново: Саша',
    'Удалить игрока в корзину',
  ])
  const tabs = frame.locator('.pa-tabs [role="tab"]')
  await expect(tabs).toHaveCount(1)
  await expect(tabs.first()).toContainText('Саша')
  await expect(tabs.first()).toHaveAttribute('aria-selected', 'true')
  await expect(tabs.first()).not.toContainText('Миша')
})

test('К4.2 Э2К.34: выбор тренера сохраняет четыре портрета, Макса и усечённую шапку', async ({ page }) => {
  const frame = await openFrame(page, 'Э2К.34', 'club.coach-pick', '.pick .ccard')
  const pick = frame.locator('.pick')
  await expect(pick.locator('.steps')).toHaveText('Новый клуб · шаг 4 из 6')
  await expect(pick.locator('h1')).toHaveText('Выбери тренера')
  await expect(pick.locator('.lead')).toHaveText('Он поведёт твой клуб. Остальные трое станут тренерами соперников.')
  expect(await actions(pick, '.ccard')).toEqual(['Тренер Макс', 'Тренер Степаныч', 'Тренер Вера', 'Тренер Бас'])
  expect(await assetNames(pick, '.ccard img')).toEqual(['young-pick.webp', 'veteran-pick.webp', 'ponytail-pick.webp', 'bigbeard-pick.webp'])
  await expect(pick.locator('.ccard[aria-pressed="true"]')).toHaveCount(1)
  await expect(pick.locator('.ccard[aria-pressed="true"]')).toHaveText('Тренер Макс')
  const choose = pick.locator('.col > button')
  expect(await actions(pick, '.col > button')).toEqual(['ВыбратьEnter'])
  await choose.focus()
  await expect(choose).toHaveCSS('outline-color', 'rgb(255, 255, 255)')
  const header = frame.locator('.kb-top')
  await expectAssets(header, ['logo.webp'])
  await expect(header.locator('.kb-snd')).toHaveCount(1)
  await expect(header.locator('nav')).toHaveCount(0)
  await expect(header.locator('.kb-tools button')).toHaveCount(1)
})

test('К13 Э8.24: старт «Пар» сохраняет новое, четыре свободные пары и два действия перерыва', async ({ page }) => {
  // Ловит: старт строится как повтор или как игра с нижней полосой «Ответить».
  const frame = await openFrame(page, 'Э8.24', 'learn-pairs.start', '.win.start')
  const win = frame.locator('[role="dialog"]')
  await expect(win.locator('.new')).toHaveText('новое')
  await expect(win.locator('.lead')).toHaveText('Соедини линиями пары: игрок-палец — его клавиша, игрок — позиция. Неверная линия — промах.')
  await expect(win.locator('.match .pill')).toHaveCount(8)
  await expect(win.locator('.band')).toHaveCount(0)
  expect(await actions(win, '.foot button')).toEqual(['ИгратьEnter', 'ПропуститьEsc'])
  await expectAssets(win, ['icon-pairs.webp', 'arena-pairs-board.webp', 'young-face.webp', 'hands-l.webp', 'hands-r.webp'])
})

for (const viewport of [{ width: 1920, height: 1080, code: 'Э8.25' }, { width: 1024, height: 640, code: 'Э8.26' }]) {
  test(`К13 Э8.25/.26: три связи «Пар» и ошибка правого указательного на Ж вместо О (${viewport.width})`, async ({ page }) => {
    // Ловит: три верные связи и промах четвёртой строкой на А вместо принятого состояния [Ф, А, Ж, —].
    await page.setViewportSize(viewport)
    const frame = await openFrame(page, viewport.code, 'learn-pairs.play', '.forms.pairs')
    const win = frame.locator('[role="dialog"]')
    const left = await win.locator('.match .left').evaluateAll((items) => items.map((item) => item.getAttribute('aria-label')))
    expect(left).toEqual([
      'Строка слева: левый мизинец, соединена',
      'Строка слева: левый указательный, соединена',
      'Строка слева: правый указательный, соединена',
      'Строка слева: правый мизинец',
    ])
    expect(await win.locator('.match .right').evaluateAll((items) => items.map((item) => item.getAttribute('aria-label')))).toEqual([
      'Строка справа 1: а',
      'Строка справа 2: ж',
      'Строка справа 3: о',
      'Строка справа 4: ф',
    ])
    await expect(win.locator('.band.miss .say')).toHaveText('✗ Неверная линия: правый указательный — на о, не на ж')
    await expect(win.getByRole('button', { name: 'Enter — дальше', exact: true })).toBeVisible()
    await expect(win.getByRole('button', { name: /Ответить/u })).toHaveCount(0)
    await expect(win.locator('.prog')).toHaveText('1 из 2раундов')
    await expect(win.locator('.stats')).toHaveText('1промах0:18время')
    await expectAssets(win, ['icon-pairs.webp', 'arena-pairs-board.webp', 'young-face.webp', 'hands-l.webp', 'hands-r.webp'])
  })
}

test('К13 Э8.27: итог «Пар» на Базе — рекорд повтора, ноль монет, «Ещё раз» и «На Базу»', async ({ page }) => {
  // Ловит: старая фикстура перерыва даёт монетную награду и «Второй тайм» вместо принятого итога на Базе.
  const frame = await openFrame(page, 'Э8.27', 'learn-pairs.end', '.arena .end')
  const win = frame.locator('[role="dialog"]')
  await expect(win.locator('.lead')).toHaveText('Золото уже взято: на Базе можно играть сколько хочешь — только на рекорд.')
  await expect(win.locator('.lines b')).toHaveText('«Пары»: золото')
  await expect(win.locator('.lines span').nth(0)).toContainText('Без промахов за 0:44 — быстрее прошлого рекорда (0:48).')
  await expect(win.locator('.lines span').nth(1)).toHaveText('Золото уже взято: монет нет, играем на рекорд.')
  await expect(win.locator('.pay')).toHaveText('Рекорд0:44')
  await expect(win.locator('.zero')).toHaveText('0 монет · только рекорд времени')
  await expect(win.locator('.stats')).toHaveText('0промахов0:44время')
  expect(await actions(win, '.foot button')).toEqual(['Ещё разEnter', 'На БазуEsc'])
  await expect(win.getByRole('button', { name: /Второй тайм|Ещё игра/u })).toHaveCount(0)
  await expectAssets(win, ['icon-pairs.webp', 'referee-thumbs-up.webp'])
})

test('К13 Э8.28: старт повтора на Базе сохраняет серебро 0:41 и выход на Базу', async ({ page }) => {
  // Ловит: кадр Базы превращается в первый запуск с «новое» или в перерыв с «Пропустить».
  const frame = await openFrame(page, 'Э8.28', 'learn-arrows.start-base', '.win.start')
  const win = frame.locator('[role="dialog"]')
  await expect(win.locator('.best')).toHaveText('лучшая: серебро · 0:41')
  await expect(win.locator('.new')).toHaveCount(0)
  await expect(win.locator('.stake')).toHaveText(/За новые медали — до \+1/u)
  expect(await actions(win, '.foot button')).toEqual(['ИгратьEnter', 'На БазуEsc'])
  await expect(win.getByText(/Игру можно пропустить/u)).toHaveCount(0)
  await expectAssets(win, ['icon-pass-arrows.webp'])
})

for (const item of [
  { code: 'Э3.11', viewport: { width: 1920, height: 1080 }, popup: true },
  { code: 'Э3.14', viewport: { width: 1024, height: 640 }, popup: false },
]) {
  test(`К13 071-Т53 ${item.code}: принятая постановка карточки пересдачи по ширине кадра`, async ({ page }) => {
    // Ловит: fixture school.hover=10 без учёта ширины ставит «щелчок — пересдать» на Э3.14, где принятого popup нет.
    await page.setViewportSize(item.viewport)
    const frame = await openFrame(page, item.code, 'school-hub.hub-s22', 'main.school .table')
    const popup = frame.locator('main.school .pop.tail')
    await expect(popup).toHaveCount(item.popup ? 1 : 0)
    if (item.popup) {
      await expect(popup).toContainText('Тур 10')
      await expect(popup).toContainText(ru.school.pop.click)
    }
  })
}

for (const viewport of [{ width: 1920, height: 1080, code: 'Э3.39' }, { width: 1024, height: 640, code: 'Э3.40' }]) {
  test(`К13 071-Т57 ${viewport.code}: вторая задача поля и реплика молодого тренера`, async ({ page }) => {
    // Ловит: кадр берёт t-expr-points вместо t-expr-field либо скрывает hint после сыгранного тура того же вида.
    await page.setViewportSize(viewport)
    const frame = await openFrame(page, viewport.code, 'school-task.tour-b2', 'main.tour .q')
    await expect(frame.locator('.zad')).toHaveText('ЗАДАНИЕ 2')
    await expect(frame.locator('.q')).toContainText('Поле для мини-футбола разметили на клетки.')
    await expect(frame.locator('.coach')).toHaveText('Длина — это ширина и ещё 2 клетки.')
    await expect(frame.locator('.coach img')).toHaveAttribute('src', /young-face\.webp$/)
    await expect(frame.locator('.col > p')).toHaveText('Верных: 1 из 5')
    await expect(frame.locator('.col .nums [role="listitem"]')).toHaveText(['1✓', '2', '3', '4', '5'])
  })
}

test('К13 071-Т57 Э3.41: четыре принятых абзаца и чертёж длинной задачи', async ({ page }) => {
  // Ловит: long выбирает другую задачу банка по длине текста; в кадре пропадают абзацы или рисунок поля.
  await page.setViewportSize({ width: 1920, height: 1080 })
  const frame = await openFrame(page, 'Э3.41', 'school-task.tour-b2-long', 'main.tour .q')
  await expect(frame.locator('.zad')).toHaveText('ЗАДАНИЕ 2')
  for (const text of [
    'Поле для мини-футбола разметили на клетки.',
    'Тренер разметил поле мелом: сначала провёл границу, потом поставил в углах четыре флажка.',
    'Через поле будут бегать по очереди три команды, и каждая занимает свою часть клеток.',
    'Вторая команда занимает всё остальное, кроме полосы для судей: она шире на 2 клетки, чем полоса первой.',
  ]) await expect(frame.locator('.q')).toContainText(text)
  await expect(frame.locator('.fig')).toBeVisible()
  await expect(frame.locator('.coach')).toHaveText('')
  await expect(frame.getByRole('button', { name: new RegExp(ru.paper.go) })).toBeInViewport()
})

test('К13 071-Т57 Э3.42: пример на 30 вопросов, 12 верных, окно 14–19 и пороги 20/25/30', async ({ page }) => {
  // Ловит: вместо принятого примера показываются обычные «Тур 10» и 3/4/5, а 30 номеров не ограничены окном у текущего 17-го.
  await page.setViewportSize({ width: 1920, height: 1080 })
  const frame = await openFrame(page, 'Э3.42', 'school-task.tour-b2-many', 'main.tour .q')
  await expect(frame.locator('.col h2')).toHaveText('Пример: тест на 30 вопросов')
  await expect(frame.locator('.col > p')).toHaveText('Верных: 12 из 30')
  await expect(frame.locator('.zad')).toHaveText('ЗАДАНИЕ 17')
  await expect(frame.locator('.q')).toContainText('Поле для мини-футбола разметили на клетки.')
  await expect(frame.locator('.col .marks > div > span:last-child')).toHaveText(['20', '25', '30'])
  const nums = frame.locator('.col .nums [role="listitem"]')
  await expect(nums).toHaveText(['14✗', '15✗', '16✗', '17', '18', '19'])
  for (const i of [0, 1, 2]) await expect(nums.nth(i)).toHaveClass('bad')
  await expect(nums.nth(3)).toHaveClass('cur')
  await expect(frame.locator('.coach')).toHaveText('')
})

for (const code of ['Э3.39', 'Э3.42'] as const) {
  test(`К13 071-Т57 ${code}: подпись вида не повторяется в вопросе`, async ({ page }) => {
    // Ловит: предложение из ru.paper.kind.expr второй раз напечатано в конце условия задачи.
    const id = code === 'Э3.39' ? 'school-task.tour-b2' : 'school-task.tour-b2-many'
    const frame = await openFrame(page, code, id, 'main.tour .q')
    await expect(frame.locator('.kind')).toHaveText(ru.paper.kind.expr)
    await expect(frame.locator('.q')).not.toContainText(ru.paper.kind.expr)
  })
}

test('К13 071-Т57 Э3.41: у прокрутки условия видны дорожка 12 px и ползунок 62 %', async ({ page }) => {
  // Ловит: native overflow в безголовом Chrome оставляет прокрутку без видимых дорожки и ползунка.
  const frame = await openFrame(page, 'Э3.41', 'school-task.tour-b2-long', 'main.tour .q')
  const row = frame.locator('.row')
  const track = frame.locator('.qscroll')
  const thumb = track.locator('i')
  await expect(track).toBeVisible()
  await expect(thumb).toBeVisible()
  const trackBox = await track.boundingBox()
  const thumbBox = await thumb.boundingBox()
  if (!trackBox || !thumbBox) throw new Error('нет геометрии прокрутки условия')
  const cssWidth = await track.evaluate((el) => parseFloat(getComputedStyle(el).width))
  expect(cssWidth).toBe(12)
  const scale = trackBox.width / cssWidth
  expect(thumbBox.width).toBeCloseTo(12 * scale, 2)
  expect(thumbBox.x).toBeCloseTo(trackBox.x, 0)
  expect(thumbBox.y).toBeCloseTo(trackBox.y, 0)
  expect(thumbBox.height / trackBox.height).toBeCloseTo(0.62, 2)
  const size = await row.evaluate((el) => ({ visible: el.clientHeight, full: el.scrollHeight }))
  expect(size.full).toBeGreaterThan(size.visible)
  await row.evaluate((el) => { el.scrollTop = el.scrollHeight })
  await expect.poll(() => row.evaluate((el) => el.scrollTop)).toBeGreaterThan(0)
})

test('К13 071-Т57 Э3.42: номер 14 частично срезан внутренним списком, внешняя полоса остаётся', async ({ page }) => {
  // Ловит: -22 px на clipping-контейнере вместо списка — номер 14 не срезан, а вся полоса съезжает вверх.
  const frame = await openFrame(page, 'Э3.42', 'school-task.tour-b2-many', 'main.tour .q')
  const strip = frame.locator('.col .nums.many')
  const first = strip.locator('[role="listitem"]').first()
  await expect(strip).toHaveCSS('margin-top', '0px')
  await expect(strip.locator('.nums-list')).toHaveCSS('margin-top', '-22px')
  const clip = await strip.boundingBox()
  const item = await first.boundingBox()
  if (!clip || !item) throw new Error('нет геометрии полосы номеров')
  expect(item.y).toBeLessThan(clip.y)
  expect(item.y + item.height).toBeGreaterThan(clip.y)
  const cssHeight = await first.evaluate((el) => parseFloat(getComputedStyle(el).height))
  expect(cssHeight).toBe(48)
  const scale = item.height / cssHeight
  expect(item.y + item.height - clip.y).toBeCloseTo(28 * scale, 2)
  const bars = await strip.evaluate((el) => ({
    track: getComputedStyle(el, '::before').width,
    thumb: getComputedStyle(el, '::after').width,
  }))
  expect(bars).toEqual({ track: '12px', thumb: '12px' })
})
