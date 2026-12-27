/**
 * Шапка из одного места (071 Т1, К3) и один «Клуб» окном поверх экрана (071 Т3, 1.1): на Доме щелчок «Лист лиги» → окно поверх Дома → Esc → Дом; F5 с `?win=sheet` — окно на месте;
 * монеты в шапке ведут в Лавку; Карта → «Клуб» → окно с тренером и формой → Esc → Карта, F5 с `?win=club` — окно на месте. Подписи — из `src/i18n/ru`.
 */
import { expect, test, type Locator, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { ru } from '../../src/i18n/ru'
import { firstRun } from './lib/firstRun'

const defaultCoach = (JSON.parse(readFileSync(new URL('../../src/content/coach.json', import.meta.url), 'utf8')) as { coaches: { name: string; greet: string }[] }).coaches[0]!

/** У первого запуска остаются только логотип и звук; `?win=` не достаёт окна оболочки. */
async function expectFirstRunHeader(page: Page): Promise<void> {
  const header = page.locator('.kb-top')
  await expect(header).toBeVisible()
  await expect(header.locator('.logo')).toBeVisible()
  await expect(header.locator('.kb-snd')).toBeVisible()
  await expect(header.locator('nav')).toHaveCount(0)
  await expect(page.locator('.kb-who')).toHaveCount(0)
  await expect(page.getByRole('dialog', { name: ru.map.leagueSheet, exact: true })).toHaveCount(0)
  await expect(page.getByRole('dialog', { name: ru.frame.menu.club, exact: true })).toHaveCount(0)
}

async function reachCoachGreeting(page: Page): Promise<void> {
  await page.goto('./#/start')
  await page.getByRole('button', { name: ru.start.fresh.go }).click()
  await page.getByRole('button', { name: ru.start.club.save }).click()
  await page.getByRole('button', { name: ru.start.coach.pick }).click()
  await expect(page.locator('.greet')).toBeVisible()
}

test('Дом: «Лист лиги» — окно поверх Дома, F5 не теряет окно, Esc возвращает на Дом; монеты — Лавка', async ({ page }) => {
  await firstRun(page)

  await page.getByRole('button', { name: ru.home.leagueSheet }).click()
  await expect(page).toHaveURL(/#\/home\?win=sheet/)
  const sheet = page.getByRole('dialog', { name: ru.map.leagueSheet })
  await expect(sheet).toBeVisible()
  const close = sheet.getByRole('button', { name: ru.kit.close })
  await expect(close).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(close).toBeFocused() // обычная модалка не выпускает фокус к звуку в шапке

  await page.reload()
  await expect(sheet).toBeVisible()

  await page.keyboard.press('Escape')
  await expect(sheet).toBeHidden()
  await expect(page).toHaveURL(/#\/home(?!\?win)/)

  await page.locator('.kb-head .co').click()
  await expect(page).toHaveURL(/#\/shop/)
})

test('Карта: «Клуб» — окно с тренером и формой поверх Карты, F5 не теряет окно, Esc возвращает на Карту', async ({ page }) => {
  await firstRun(page)

  const menu = page.getByRole('navigation', { name: ru.frame.menuLabel })
  await menu.getByRole('link', { name: ru.frame.menu.map, exact: true }).click()
  await expect(page).toHaveURL(/#\/map/)
  await menu.getByRole('link', { name: ru.frame.menu.club, exact: true }).click()
  await expect(page).toHaveURL(/#\/map\?win=club/)

  const club = page.getByRole('dialog', { name: ru.frame.menu.club })
  await expect(club).toBeVisible()
  await expect(club.getByText(ru.club.coachSub)).toBeVisible()
  await expect(club.getByRole('button', { name: ru.club.coachSwap })).toBeVisible()
  await expect(club.getByText(ru.club.speed)).toBeVisible()
  await expect(club.getByText(ru.club.onBack)).toBeVisible()

  await page.reload()
  await expect(club).toBeVisible()

  await page.keyboard.press('Escape')
  await expect(club).toBeHidden()
  await expect(page).toHaveURL(/#\/map(?!\?win)/)
})

test('Дом: «Клуб» — то же окно поверх Дома; «Сменить ›» → выбор → назад в окно', async ({ page }) => {
  await firstRun(page)

  await page.getByRole('navigation', { name: ru.frame.menuLabel }).getByRole('link', { name: ru.frame.menu.club, exact: true }).click()
  await expect(page).toHaveURL(/#\/home\?win=club/)
  const club = page.getByRole('dialog', { name: ru.frame.menu.club })
  await expect(club).toBeVisible()

  await club.getByRole('button', { name: ru.club.coachSwap }).click()
  const swap = page.getByRole('dialog', { name: ru.club.swap.title })
  await expect(swap).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(swap).toBeHidden()
  await expect(club).toBeVisible()
  await expect(page).toHaveURL(/#\/home\?win=club/)
})


test('071 Т25: «Клуб → Изменить» держит фокус и ввод, Esc возвращает карточку, последний Esc — исходную ссылку', async ({ page }) => {
  // Ловит: закрытая карточка перетягивает фокус после открытия редактора, а конец цепочки теряет исходный opener.
  await firstRun(page)

  const menu = page.getByRole('navigation', { name: ru.frame.menuLabel })
  const clubLink = menu.getByRole('link', { name: ru.frame.menu.club, exact: true })
  await clubLink.click()
  const club = page.getByRole('dialog', { name: ru.frame.menu.club })
  await page.keyboard.press('Escape')
  await expect(club).toBeHidden()
  await expect(clubLink).toBeFocused()

  await clubLink.click()
  await club.getByRole('button', { name: ru.club.edit }).click()

  const edit = page.getByRole('dialog', { name: ru.start.club.title })
  await expect(edit).toBeVisible()
  await expect(edit.getByRole('button', { name: ru.start.club.save })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(edit.getByRole('button', { name: ru.start.club.cancel })).toBeFocused()
  await page.keyboard.press('Tab')
  const name = edit.getByRole('textbox', { name: ru.start.club.name })
  await expect(name).toBeFocused()
  await page.keyboard.press('Control+A')
  await page.keyboard.insertText('Новый клуб')
  await expect(name).toHaveValue('Новый клуб')

  await page.keyboard.press('Escape')
  await expect(club).toBeVisible()
  expect(await club.evaluate((el) => el.contains(document.activeElement))).toBe(true)
  await page.keyboard.press('Escape')
  await expect(club).toBeHidden()
  await expect(clubLink).toBeFocused()
})

test('К13 067 Т22: на модальном приветствии /start Tab → звук → Enter реально выключает весь звук', async ({ page }) => {
  // Ловит: KitModal снова запирает Tab в карточке; Enter только открывает меню, но не даёт с клавиатуры выключить звук.
  await reachCoachGreeting(page)
  const greeting = page.getByRole('dialog', { name: defaultCoach.name })
  const next = page.getByRole('button', { name: ru.start.coach.next })
  const sound = page.getByRole('button', { name: ru.sound.openOn })
  await expect(next).toBeFocused()
  expect(await greeting.ariaSnapshot()).toContain(`- button "${ru.sound.openOn}"`)
  await page.keyboard.press('Tab')
  await expect(sound).toBeFocused()
  await page.keyboard.press('Enter')

  const menu = page.locator('.sound-menu')
  const all = page.getByRole('switch', { name: ru.sound.all })
  await expect(menu).toBeVisible()
  expect(await greeting.ariaSnapshot()).toContain(`- switch "${ru.sound.all}"`)
  await expect(all).toHaveAttribute('aria-checked', 'true')
  await page.keyboard.press('Tab')
  await expect(menu.getByRole('button', { name: ru.sound.levels })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(all).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(all).toHaveAttribute('aria-checked', 'false')
  await expect(page.getByRole('button', { name: ru.sound.openOff })).toHaveClass(/off/)

  await page.keyboard.press('Escape')
  await expect(menu).toBeHidden()
  await expect(page.getByRole('button', { name: ru.sound.openOff })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(next).toBeFocused() // из разрешённого звука цикл возвращается в окно
})

test('К13 067 Т22: особая шапка на шагах /start, золотая кайма (Момент 8), приветствие и обычная шапка на /home', async ({ page }) => {
  // Ловит: потерю логотипа/звука, возврат nav или PlayerMenu, открытие HeadWindows по `?win=`, потерю золотой каймы #f4c24a и реплики тренера.
  await page.goto('./#/start?win=club')
  const fresh = page.getByRole('dialog', { name: ru.start.fresh.title })
  await expect(fresh).toBeVisible()
  await expectFirstRunHeader(page)
  await page.goto('./#/start?win=sheet')
  await expect(fresh).toBeVisible()
  await expectFirstRunHeader(page)
  await expect(page.getByText(ru.start.fresh.coachHello)).toBeVisible()
  await fresh.getByRole('link', { name: ru.start.fresh.lost }).click()
  const load = page.getByRole('dialog', { name: ru.start.lost.title, exact: true })
  await expect(load).toBeVisible()
  await expectFirstRunHeader(page)
  await load.getByRole('button', { name: ru.start.lost.newClub }).click()
  await expect(fresh).toBeVisible()

  await fresh.getByRole('button', { name: ru.start.fresh.go }).click()
  const club = page.getByRole('dialog', { name: ru.start.club.title })
  await expect(club).toBeVisible()
  await expectFirstRunHeader(page)
  await club.getByRole('button', { name: ru.start.club.save }).click()
  await expect(page.getByRole('heading', { name: ru.start.coach.title })).toBeVisible()
  await expectFirstRunHeader(page)

  const pick = page.getByRole('button', { name: ru.start.coach.pick })
  const shadowOf = () => pick.evaluate((el) => getComputedStyle(el).boxShadow)
  const normalShadow = await shadowOf()
  expect(normalShadow).toContain('rgb(244, 194, 74)')
  await pick.focus()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Shift+Tab')
  await expect(pick).toBeFocused()
  expect(await pick.evaluate((el) => el.matches(':focus-visible'))).toBe(true)
  await expect.poll(shadowOf).toContain('rgb(255, 246, 224)')
  expect(await pick.evaluate((el) => getComputedStyle(el).outlineColor)).toBe('rgb(255, 255, 255)')

  await pick.click()
  await expect(page.getByRole('dialog', { name: defaultCoach.name })).toBeVisible()
  await expect(page.locator('.greet')).toHaveText(defaultCoach.greet)
  await expectFirstRunHeader(page)
  await page.getByRole('button', { name: ru.start.coach.next }).click()

  await expect(page).toHaveURL(/#\/home/)
  await expect(page.getByRole('navigation', { name: ru.frame.menuLabel })).toBeVisible()
  await expect(page.locator('.kb-who-btn')).toBeVisible()
})

test('071 Т15 / Ц4.1: с экрана «Кто играет?» кнопка Назад и Esc независимо возвращают в Дом с обычной шапкой', async ({ page }) => {
  // Ловит: ребёнок застревает на #/who без шапки; возврат работает только кнопкой или только Esc.
  await firstRun(page)

  const player = page.getByRole('button', { name: new RegExp(ru.frame.playerMenu.open) })
  const menu = page.getByRole('navigation', { name: ru.frame.menuLabel })
  async function toWho(): Promise<void> {
    await player.click()
    await page.getByRole('link', { name: ru.frame.playerMenu.change }).click()
    await expect(page).toHaveURL(/#\/who/)
    await expect(page.getByRole('heading', { name: ru.players.title })).toBeVisible()
    await expect(page.locator('.kb-top')).toHaveCount(0)
  }
  async function expectHome(): Promise<void> {
    await expect(page).toHaveURL(/#\/home/)
    await expect(menu).toBeVisible()
    await expect(player).toBeVisible()
  }

  await toWho()
  await page.getByRole('button', { name: new RegExp(ru.kit.back) }).click()
  await expectHome()

  await toWho()
  await page.keyboard.press('Escape')
  await expectHome()
})

for (const kind of ['sound', 'player'] as const) {
  test(`071 Т13: ${kind} поверх настоящего комикса — Tab в меню, первый Esc только меню, второй закрывает комикс`, async ({ page }) => {
    await firstRun(page, false)
    const comic = page.getByRole('dialog')
    await expect(comic).toBeVisible()

    const button = kind === 'sound'
      ? page.getByRole('button', { name: ru.sound.openOn })
      : page.getByRole('button', { name: new RegExp(ru.frame.playerMenu.open) })
    const menu = page.locator(kind === 'sound' ? '.sound-menu' : '.kb-who-panel')
    await button.click()
    await expect(menu).toBeVisible()

    await page.keyboard.press('Tab')
    const inside = await page.evaluate((selector) => document.activeElement?.closest(selector) !== null, kind === 'sound' ? '.sound-menu' : '.kb-who-panel')
    expect(inside).toBe(true)
    await expect(comic).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(menu).toBeHidden()
    await expect(comic).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(comic).toBeHidden()
  })
}


type HitBox = { x: number; y: number; width: number; height: number }

/** Видимая рамка и фактическая область нажатия, включая прозрачный ::before; координаты — CSS px окна. */
async function hitMeasure(locator: Locator): Promise<{ visible: HitBox; hit: HitBox }> {
  await expect(locator).toBeVisible()
  if (await locator.evaluate((el) => el.matches('button.key-btn, button.kb-chip, .kb-top nav a, .kb-pause, .kb-snd, .kb-who-btn'))) {
    await expect.poll(() => locator.evaluate((el) => getComputedStyle(el, '::before').minWidth)).toBe('44px')
  }
  return locator.evaluate((el) => {
    const element = el as HTMLElement
    const rect = element.getBoundingClientRect()
    const visible = { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
    const style = getComputedStyle(element, '::before')
    if (style.content === 'none') return { visible, hit: visible }
    const width = parseFloat(style.width)
    const height = parseFloat(style.height)
    const left = style.left === 'auto'
      ? element.offsetWidth - parseFloat(style.right) - width
      : parseFloat(style.left)
    const top = style.top === 'auto'
      ? element.offsetHeight - parseFloat(style.bottom) - height
      : parseFloat(style.top)
    const transform = new DOMMatrixReadOnly(style.transform)
    const sx = rect.width / element.offsetWidth
    const sy = rect.height / element.offsetHeight
    return {
      visible,
      hit: {
        x: rect.x + (left + transform.e) * sx,
        y: rect.y + (top + transform.f) * sy,
        width: width * sx,
        height: height * sy,
      },
    }
  })
}

function overlap(a: HitBox, b: HitBox): number {
  const width = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x))
  const height = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y))
  // Доли px от округления масштаба сцены — не наезд: кликабельный промах соседа начинается за этим порогом.
  return width <= 0.5 || height <= 0.5 ? 0 : width * height
}

test('4.19: «Купить», шапка, «Все газеты» и «Имя и номер» имеют цель ≥44 px без перекрытий на 1024/1920/2560', async ({ page }) => {
  test.setTimeout(120_000)
  // Ловит: видимая кнопка остаётся 22–30 px либо её расширенная область перехватывает соседнюю цель; computed ::before учтён отдельно от bounding box.
  for (const viewport of [{ width: 1024, height: 640 }, { width: 1920, height: 1080 }, { width: 2560, height: 1080 }]) {
    await page.setViewportSize(viewport)
    for (const id of ['shop.confirm', 'museum.17', 'locker.17']) {
      await page.goto(`./?t27=${viewport.width}-${id}#/dev/frame/${id}`)
      await expect(page.locator(`[data-frame="${id}"]`)).toHaveText(/\S/)
      if (id === 'shop.confirm') {
        await expect(page.getByRole('dialog')).toBeVisible()
        await page.keyboard.press('Escape')
        await expect(page.getByRole('dialog')).toHaveCount(0)
      }
      const named = id === 'shop.confirm'
        ? page.locator('.item .key-btn:not(:disabled)')
        : id === 'museum.17'
          ? page.getByRole('button', { name: ru.museum.allPapers, exact: true })
          : page.getByRole('button', { name: ru.album.locker.nameNumber, exact: true })
      await expect(named.first(), `${id}: нет названной цели`).toBeVisible()
      expect(await named.count()).toBeGreaterThan(0)
      const header = page.locator('.kb-top nav a[href], .kb-who-btn, .kb-snd')
      for (const target of [named, header]) {
        for (let i = 0; i < await target.count(); i++) {
          const { hit } = await hitMeasure(target.nth(i))
          expect(hit.width, `${id} ${viewport.width}: ширина цели ${i}`).toBeGreaterThanOrEqual(44)
          expect(hit.height, `${id} ${viewport.width}: высота цели ${i}`).toBeGreaterThanOrEqual(44)
        }
      }

      const all = page.locator('button.key-btn:not(:disabled), button.kb-chip:not(:disabled), .kb-top nav a[href], .kb-who-btn, .kb-snd, .museum button.pm')
      const boxes: HitBox[] = []
      for (let i = 0; i < await all.count(); i++) boxes.push((await hitMeasure(all.nth(i))).hit)
      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          expect(overlap(boxes[i]!, boxes[j]!), `${id} ${viewport.width}: цели ${i} и ${j} пересекаются: ${JSON.stringify([boxes[i], boxes[j]])}`).toBe(0)
        }
      }
    }
  }
})

/** Щелчок в добавленной полосе за пределами видимой кнопки, затем настоящие Tab и Enter. */
async function clickAddedArea(page: Page, target: Locator): Promise<void> {
  const { visible, hit } = await hitMeasure(target)
  const topBand = visible.y - hit.y
  const botBand = hit.y + hit.height - (visible.y + visible.height)
  const y = topBand >= 0.5 && visible.y >= 4 ? hit.y + topBand / 2 : visible.y + visible.height + botBand / 2
  expect(y).toBeGreaterThanOrEqual(hit.y)
  expect(y).toBeLessThanOrEqual(hit.y + hit.height)
  await page.mouse.click(visible.x + visible.width / 2, y)
}

async function tabTo(page: Page, target: Locator): Promise<void> {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  for (let i = 0; i < 70; i++) {
    if (await target.evaluate((el) => el === document.activeElement)) return
    await page.keyboard.press('Tab')
  }
  await expect(target).toBeFocused()
}

test('4.19: у выбранной собранной формы нижняя кромка «Надеть» надевает форму на 1024/1920/2560', async ({ page }) => {
  // Ловит: ::before «Рассмотреть» перекрывает видимую «Надеть»; computed-рамки исходного кадра этого не видят.
  for (const viewport of [{ width: 1024, height: 640 }, { width: 1920, height: 1080 }, { width: 2560, height: 1080 }]) {
    await page.setViewportSize(viewport)
    await page.goto(`./?t27-edge=${viewport.width}#/dev/frame/locker.17`)
    await expect(page.locator('[data-frame="locker.17"]')).toHaveText(/\S/)
    const card = page.locator('li.kc').filter({ has: page.getByText('Сороки', { exact: true }) })
    await card.click()
    await expect(card).toHaveClass(/focus/)
    const wear = card.getByRole('button', { name: new RegExp(ru.album.pack.wear) })
    await expect(wear).toBeVisible()
    await wear.hover()
    const point = await wear.evaluate((el) => {
      const rect = el.getBoundingClientRect()
      return { x: rect.x + rect.width / 2, y: rect.y + rect.height - 2 }
    })
    const hitWear = await page.evaluate(({ x, y }) => {
      const hit = document.elementFromPoint(x, y)
      return hit?.closest('button')?.textContent?.includes('Надеть') ?? false
    }, point)
    expect(hitWear, `${viewport.width}: нижняя кромка принадлежит «Надеть»`).toBe(true)
    await page.mouse.click(point.x, point.y)
    await expect(card).toContainText(ru.album.locker.viewShort)
    await expect(page.getByRole('img', { name: ru.album.locker.hangerAlt.replace('{name}', 'Сороки') })).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  }
})

test('4.19: расширенные цели работают мышью, с Tab и Enter; Esc возвращает на тот же кадр', async ({ page }) => {
  // Ловит: прозрачная область есть только в computed style, но не принимает событие; клавиатурный фокус не доходит до цели.
  await page.setViewportSize({ width: 1024, height: 640 })
  for (const id of ['shop.confirm', 'museum.17', 'locker.17']) {
    await page.goto(`#/dev/frame/${id}`)
    await expect(page.locator(`[data-frame="${id}"]`)).toHaveText(/\S/)
    if (id === 'shop.confirm') {
      await expect(page.getByRole('dialog')).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(page.getByRole('dialog')).toHaveCount(0)
    }
    const target = id === 'shop.confirm'
      ? page.locator('.item .key-btn:not(:disabled)').first()
      : id === 'museum.17'
        ? page.getByRole('button', { name: ru.museum.allPapers, exact: true })
        : page.getByRole('button', { name: ru.album.locker.nameNumber, exact: true })
    await expect(target).toBeVisible()
    await clickAddedArea(page, target)
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await tabTo(page, target)
    await page.keyboard.press('Enter')
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
  }

  await page.goto('#/dev/frame/museum.17')
  for (const [button, menu] of [['.kb-snd', '.sound-menu'], ['.kb-who-btn', '.kb-who-panel']] as const) {
    const target = page.locator(button)
    await clickAddedArea(page, target)
    await expect(page.locator(menu)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.locator(menu)).toBeHidden()
    await tabTo(page, target)
    await page.keyboard.press('Enter')
    await expect(page.locator(menu)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.locator(menu)).toBeHidden()
  }
})
