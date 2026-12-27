import { expect, test } from '@playwright/test'
import { ru } from '../../src/i18n/ru'
import { firstRun } from './lib/firstRun'
import { playMatch, pressChar } from './lib/typingBot'
import { cursorPos, openMatch } from './lib/matchStart'

test('4.6 ТЗ-2.21: «В Дом» во вступлении уходит без начала матча', async ({ page }) => {
  // Ловит: видимая, но не подключённая кнопка выхода из вступления.
  await firstRun(page)
  await page.getByRole('button', { name: ru.home.go }).click()
  await expect(page).toHaveURL(/#\/match/, { timeout: 10_000 })
  const help = page.getByRole('heading', { name: ru.handsHelp.title, exact: true })
  const home = page.getByRole('button', { name: ru.match.intro.home, exact: true })
  await expect(help.or(home).first()).toBeVisible()
  if (await help.isVisible()) {
    await page.keyboard.press('Escape')
    await expect(help).toHaveCount(0)
  }
  await home.click()
  await expect(page).toHaveURL(/#\/home$/)
  await expect(page.getByRole('button', { name: ru.home.go })).toBeVisible()
})

test('4.6 ТЗ-2.21: щелчок «Пауза» не печатает, звук и выход работают мышью и клавиатурой', async ({ page }) => {
  // Ловит: знак/ошибку от щелчка, печать под окном, потерю ввода после Enter, нерабочие звук, отмену и подтверждение выхода.
  await page.setViewportSize({ width: 1024, height: 640 })
  await openMatch(page)
  const current = page.locator('.plate .row.cur .c.cur')
  const first = await current.innerText()
  const cdp = await page.context().newCDPSession(page)
  const pause = page.getByRole('button', { name: new RegExp(`${ru.frame.pause}.*${ru.frame.esc}`) })
  const pauseBox = await pause.boundingBox()
  const plateBox = await page.locator('.plate').boundingBox()
  if (!pauseBox || !plateBox) throw new Error('кнопка паузы или строка набора не найдена')
  expect(pauseBox.y + pauseBox.height).toBeLessThanOrEqual(plateBox.y)

  await pause.click()
  const dialog = page.getByRole('dialog', { name: ru.match.pause.title })
  await expect(dialog).toBeVisible()
  await expect(pause).toHaveCount(0) // одна подсказка Esc: окно держит её само (журнал 12.11)
  const resume = dialog.getByRole('button', { name: new RegExp(ru.match.pause.resume) })
  await expect(resume).toBeFocused()
  const sound = dialog.getByRole('switch')
  await expect(sound).toHaveText(ru.sound.pauseOn) // Э1.12/.28: подпись переключателя видна, не одна иконка
  const soundBefore = await sound.getAttribute('aria-checked')
  await sound.click()
  await expect(sound).toHaveAttribute('aria-checked', soundBefore === 'true' ? 'false' : 'true')
  await expect(sound).toHaveText(ru.sound.pauseOff)
  await sound.focus()
  await page.keyboard.press('Enter')
  await expect(sound).toHaveAttribute('aria-checked', soundBefore ?? 'true')
  await expect(sound).toHaveText(ru.sound.pauseOn)
  await pressChar(cdp, first)
  expect(await cursorPos(page)).toBe(0)
  await resume.focus()
  await page.keyboard.press('Enter')
  await expect(dialog).toHaveCount(0)
  expect(await cursorPos(page)).toBe(0)
  await pressChar(cdp, first)
  expect(await cursorPos(page)).toBe(1)

  await page.keyboard.press('Escape')
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: ru.match.pause.quit, exact: true }).click()
  const quit = page.getByRole('dialog', { name: ru.match.quit.titlePlace.replace('{place}', ru.match.quit.place) })
  await expect(quit).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(quit).toHaveCount(0)
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: ru.match.pause.quit, exact: true }).click()
  await expect(quit.getByRole('button', { name: new RegExp(ru.match.quit.keep) })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(quit).toHaveCount(0)
  await expect(dialog).toHaveCount(0)
  expect(await cursorPos(page)).toBe(1)

  await pause.click()
  await dialog.getByRole('button', { name: ru.match.pause.quit, exact: true }).click()
  await quit.getByRole('button', { name: ru.match.quit.leave, exact: true }).click()
  await expect(page).toHaveURL(/#\/map$/) // место выхода — 065-Р70 и 065-Р122, не более старый текст ТЗ
})

test('4.6 ТЗ-2.21: Enter «Продолжить» возвращает фокус на «Паузу», повторный Enter снова открывает окно', async ({ page }) => {
  // Ловит: v-if убирает opener вместе с кнопкой, после закрытия окна активным остаётся body.
  await openMatch(page)
  const pause = page.getByRole('button', { name: new RegExp(`${ru.frame.pause}.*${ru.frame.esc}`) })
  const dialog = page.getByRole('dialog', { name: ru.match.pause.title })
  await pause.click()
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(dialog).toHaveCount(0)
  await expect(pause).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(pause).toBeFocused()
  const current = page.locator('.plate .row.cur .c.cur')
  const cdp = await page.context().newCDPSession(page)
  await pressChar(cdp, await current.innerText())
  await expect.poll(() => cursorPos(page)).toBe(1)
})

for (const [code, id, width] of [['Э1.18', 'match.penalty', 1920], ['Э1.31', 'match.penalty-2', 1024]] as const) {
  test(`К4.2 ${code}: одиночный выбор половины с доступной строкой выбора`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 1024 ? 640 : 1080 })
    await page.goto(`#/f/${code}`)
    const scope = page.locator(`[data-frame="${id}"] main.match`)
    await expect(scope).toContainText('На каком рисунке закрашена ровно половина клеток?')
    await expect(scope).toContainText(ru.paper.kind.choice)
    await expect(scope).toContainText(ru.paper.keysChoice)
    await expect(scope.locator('.pf-opt')).toHaveCount(4)
    await expect(scope.locator('.pf-opt img')).toHaveCount(4)
    await expect(scope.locator('.crash-layer')).toHaveCount(0)
  })
}

test('К4.2 Э1.19: выбрана Б, гол 4 : 1 и переход дальше', async ({ page }) => {
  await page.goto('#/f/Э1.19')
  const scope = page.locator('[data-frame="match.penalty-goal"] main.match')
  await expect(scope).toContainText('4 : 1')
  await expect(scope).toContainText('Гол!')
  await expect(scope.getByRole('button', { name: 'Б ✓', exact: true })).toBeVisible()
  await expect(scope).toContainText('Верно — гол! Счёт матча 4 : 1')
  await expect(scope.getByRole('button', { name: `${ru.result.next} ${ru.base.mini.space}`, exact: true })).toBeVisible()
})

test('К4.2 Э1.20: длинная задача — пустая соединялка и подсказка прокрутки', async ({ page }) => {
  await page.goto('#/f/Э1.20')
  const scope = page.locator('[data-frame="match.penalty-long"] main.match')
  await expect(scope).toContainText('Во дворе на Лесной прошёл турнир шести команд:')
  await expect(scope.locator('[data-kind="match"] [data-side="l"]')).toHaveCount(6)
  await expect(scope.locator('[data-kind="match"] [data-side="r"]')).toHaveCount(6)
  await expect(scope.locator('[data-kind="match"] path')).toHaveCount(0)
  await expect(scope).toContainText(ru.paper.scrollMore)
  expect(await scope.locator('.sheet .body').evaluate((el) => el.scrollTop)).toBe(0)
})

test('К4.2 Э1.21: три настоящие связи и лист прокручен к соединялке', async ({ page }) => {
  await page.goto('#/f/Э1.21')
  const scope = page.locator('[data-frame="match.penalty-long-end"] main.match')
  await expect(scope.locator('[data-kind="match"] path')).toHaveCount(3)
  for (const name of ['Строка слева: 1 место, соединена', 'Строка слева: 2 место, соединена', 'Строка слева: 6 место, соединена']) {
    await expect(scope.getByRole('button', { name, exact: true })).toBeVisible()
  }
  await expect(scope.getByRole('button', { name: 'Строка справа 3: Прогресс', exact: true })).toBeVisible()
  await expect(scope.getByRole('button', { name: 'Строка справа 5: Двор на Лесной', exact: true })).toBeVisible()
  await expect(scope.getByRole('button', { name: 'Строка справа 2: Сокол', exact: true })).toBeVisible()
  expect(await scope.locator('.sheet .body').evaluate((el) => el.scrollTop)).toBeGreaterThan(0)
  await expect(scope.locator('.more')).toHaveCount(0)
})

test('4.6 ТЗ-2.21: «Пауза → Выйти → Продолжить матч» на пенальти возвращает поле и следующий ввод', async ({ page }) => {
  // Ловит: второе окно запоминает body вместо исходного поля; после цепочки ответ клавишей не изменяется.
  await openMatch(page)
  let checked = false
  await playMatch(page, {
    secondHalf: ru.match.break.second,
    doneHash: '#/result',
    onOther: async (pg) => {
      const skip = pg.getByRole('button', { name: ru.paper.skip })
      if (!(await skip.isVisible())) return false
      const field = pg.locator('.penalty .field input:not([readonly]):not([disabled]), .penalty .field select:not([disabled]), .penalty .field button:not([disabled])').first()
      await field.focus()
      await expect(field).toBeFocused()
      await pg.keyboard.press('Escape')
      const pause = pg.getByRole('dialog', { name: ru.match.pause.title })
      await expect(pause).toBeVisible()
      await pause.getByRole('button', { name: ru.match.pause.quit, exact: true }).click()
      const quit = pg.getByRole('dialog', { name: ru.match.quit.titlePlace.replace('{place}', ru.match.quit.place) })
      await expect(quit.getByRole('button', { name: new RegExp(ru.match.quit.keep) })).toBeFocused()
      await pg.keyboard.press('Enter')
      await expect(quit).toHaveCount(0)
      await expect(pause).toHaveCount(0)
      await expect(field).toBeFocused()
      if (await field.evaluate((el) => el instanceof HTMLInputElement)) {
        await pg.keyboard.type('7')
        await expect(field).toHaveValue('7')
      } else {
        await pg.keyboard.press('Enter')
        await expect(field).toBeFocused()
      }
      await skip.click()
      checked = true
      return true
    },
  })
  expect(checked).toBe(true)
  await expect(page).toHaveURL(/#\/result/)
})
