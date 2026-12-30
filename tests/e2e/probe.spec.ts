/**
 * К6 (069 Т2): страница родителя → блок «Проверка» → урок 30 и Кубок «финал» → «Поставить» → «В игру» → Дом урока 30 с Кубком.
 * Раннер ставит dev-сервер (там `__NEXT_TOOLS__` включена по DEV); сборка без оснастки проверяется воротами `tools/site-gate.mjs`.
 * Подписи — из `src/i18n/ru`. Двойной клик «Поставить» — одна постановка: `rev` игрока +2 — постановка и выдача форм задним
 * числом при перезагрузке сеанса (071 Т14, 071-Р72: у урока 30 и титула положены формы); повтор постановки дал бы больше.
 */
import { expect, test, type Page } from '@playwright/test'
import { ru } from '../../src/i18n/ru'
import { probe } from '../../src/i18n/ru/probe'
import { firstRun } from './lib/firstRun'
import accepted from '../fixtures/accepted/base.s27.json' with { type: 'json' }

const escapeRe = (x: string): string => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** `rev` игрока на диске: ключ `…player.<pid>` в localStorage (префикс канала не важен — ищем по хвосту). */
async function playerRev(page: Page): Promise<number> {
  return page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => /player\.p[0-9a-f]+$/.test(k))
    return key === undefined ? -1 : (JSON.parse(localStorage.getItem(key) ?? '{}') as { rev: number }).rev
  })
}

test('родитель ставит урок 30 и Кубок «финал» → «В игру» → Дом урока 30 с Кубком', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))

  // игрок: первый запуск до Дома (с заставки #/ → #/start?step=club), комикс «Новый клуб» пропускаем
  await page.goto('./')
  await page.getByRole('button', { name: ru.start.fresh.go }).click()
  await expect(page).toHaveURL(/#\/start/)
  await page.getByRole('button', { name: ru.start.club.save }).click()
  await page.getByRole('button', { name: ru.start.coach.pick }).click()
  await page.getByRole('button', { name: ru.start.coach.next }).click()
  await expect(page).toHaveURL(/#\/home/)

  // страница родителя — по набранному адресу; блок «Проверка» ждёт порядок уроков (сеть)
  await page.goto('./#/parent?tab=probe')
  await expect(page.getByRole('heading', { name: probe.title })).toBeVisible()
  const lessons = page.locator('[data-probe=lesson]')
  await expect(lessons.locator('option')).not.toHaveCount(0)
  const label = (await lessons.locator('option').allTextContents()).find((o) => o.startsWith('30.'))
  if (label === undefined) throw new Error('нет урока 30 в списке')
  await lessons.selectOption({ label })
  await page.locator('[data-probe=cup]').selectOption({ label: probe.cupOpt.sf })

  // двойной клик: запись одна
  const before = await playerRev(page)
  await page.getByRole('button', { name: probe.set, exact: true }).dblclick()
  await expect(page.getByRole('status').filter({ hasText: `${probe.done} 30, ${probe.doneCup} ${probe.cupOpt.sf}` })).toBeVisible()
  expect(await playerRev(page)).toBe(before + 2) // постановка + выдача задним числом (071-Р72)
  expect(await prizesOnDisk(page)).toEqual(expect.arrayContaining(['p-star1', 'p-star2']))

  // «В игру» → Дом: урок 30 и Кубок
  await page.getByRole('link', { name: probe.go }).click()
  await expect(page).toHaveURL(/#\/home/)
  const skip = page.getByRole('button', { name: ru.kit.skip })
  if (await skip.isVisible({ timeout: 3000 }).catch(() => false)) await skip.click()
  const lessonRe = new RegExp(escapeRe(ru.home.lesson).replace('\\{n\\}', '30').replace('\\{name\\}', '.*'))
  await expect(page.locator('body')).toContainText(lessonRe)
  // Кубок на Доме: полуфинал выигран — подпись раунда «полуфинал пройден» (ТЗ-8.1)
  await expect(page.locator('body')).toContainText(ru.cup.card.done.sf)
  expect(errors).toEqual([])
})

/** Клуб игрока на диске: имя, город и форма (ключ `…player.<pid>`, раздел `club`). */
/** Призовые формы альбома на диске (раздел `album` игрока). */
async function prizesOnDisk(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => /player\.p[0-9a-f]+$/.test(k))
    const env = key === undefined ? {} : (JSON.parse(localStorage.getItem(key) ?? '{}') as { sections?: { album?: { data?: { prize?: string[] } } } })
    return env.sections?.album?.data?.prize ?? []
  })
}

async function clubOnDisk(page: Page): Promise<unknown> {
  return page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => /player\.p[0-9a-f]+$/.test(k))
    return key === undefined ? null : (JSON.parse(localStorage.getItem(key) ?? '{}') as { sections: { club: { data: unknown } } }).sections.club.data
  })
}

test('К7 «Как на кадре»: код Э5.43 → «В игру» → Кубок выигран как на кадре, клуб свой; неизвестный код — строка отказа', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await firstRun(page)
  const club = await clubOnDisk(page)
  expect(club).not.toBeNull()

  await page.goto('./#/parent?tab=probe')
  await expect(page.getByRole('heading', { name: probe.title })).toBeVisible()
  await expect(page.locator('[data-probe=lesson] option')).not.toHaveCount(0)

  // неизвестный код: строка отказа, игрок не тронут (rev тот же)
  const rev0 = await playerRev(page)
  await page.locator('[data-probe=code]').fill('Э9.99')
  await page.locator('[data-probe=as-frame]').click()
  await expect(page.getByRole('status').filter({ hasText: `${probe.frameUnknown} Э9.99` })).toBeVisible()
  expect(await playerRev(page)).toBe(rev0)

  // известный код: разделы кадра поставлены, клуб тот же
  await page.locator('[data-probe=code]').fill('Э5.43')
  await page.locator('[data-probe=as-frame]').click()
  await expect(page.getByRole('status').filter({ hasText: `${probe.frameDone} Э5.43` })).toBeVisible()
  expect(await playerRev(page)).toBe(rev0 + 2) // постановка + титульные формы задним числом (071-Р72)
  expect(await prizesOnDisk(page)).toEqual(expect.arrayContaining(['p-ystars', 'p-champ']))
  expect(await clubOnDisk(page)).toEqual(club)

  // «В игру» → Дом: Кубок на кадре Э5.43 уже наш (титул), карточка Кубка предлагает сыграть снова
  await page.getByRole('link', { name: probe.go }).click()
  await expect(page).toHaveURL(/#\/home/)
  await expect(page.locator('body')).toContainText(ru.home.cup.ours)
  await expect(page.locator('body')).toContainText(ru.home.cup.again)
  expect(errors).toEqual([])
})


test('Ловит: Э4.27 — «Три промаха» и В А О Л; игровой Э4.28 показывает изученные клавиши урока 5 (cur - 1, 078 М2)', async ({ page }) => {
  await page.goto('#/dev/frame/game-keepy.start')
  const start = page.locator('[data-frame="game-keepy.start"] .side')
  await expect(start).toContainText('Три промаха — игра закончилась.')
  await expect(start.locator('.caps kbd')).toHaveText(['в', 'а', 'о', 'л'])

  await page.goto('#/dev/frame/game-keepy.play')
  const play = page.locator('[data-frame="game-keepy.play"] .side')
  await expect(play.locator('.caps kbd')).toHaveText(['а', 'о', 'в', 'л'])
})

test('К5 Т26 · Ловит: base.s27 — пять повторных стартов, первый Мини и настоящие Enter/Space у правил', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.clock.setFixedTime(new Date(accepted.clock.now))
  await firstRun(page)
  const club = await clubOnDisk(page) as { name: string }

  // Первый Мини: чистая штатная постановка без рекордов, матч дня уже сыгран.
  await page.goto('./#/parent?tab=probe')
  await expect(page.getByRole('heading', { name: probe.title })).toBeVisible()
  const lessons = page.locator('[data-probe=lesson]')
  await expect(lessons.locator('option')).not.toHaveCount(0)
  const label = (await lessons.locator('option').allTextContents()).find((option) => option.startsWith('27.'))
  if (label === undefined) throw new Error('нет урока 27 в списке')
  await lessons.selectOption({ label })
  await page.getByLabel(probe.todayN).fill('1')
  await page.getByRole('button', { name: probe.set, exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: `${probe.done} 27` })).toBeVisible()
  await page.getByRole('link', { name: probe.go }).click()
  await expect(page).toHaveURL(/#\/home/)
  await page.goto('./#/base/mini')
  await page.reload()
  const fresh = page.locator('.side')
  await expect(fresh).toContainText(ru.base.mini.lead.replace('{club}', club.name))
  await expect(fresh).not.toContainText(ru.base.mini.goal.replace('{time}', '1:00'))
  await expect(fresh).not.toContainText(ru.base.fun.howTo)
  const freshText = (await fresh.innerText()).replace(/\s+/gu, ' ')
  const foe = freshText.indexOf('Соперник: двор на Сосновой')
  expect(foe).toBeGreaterThan(freshText.indexOf(ru.base.mini.letters))
  expect(foe).toBeLessThan(freshText.indexOf(ru.base.keepy.best))

  // Штрафной открываем штатным Кубком; отдельная DEV-кнопка сохраняет его при постановке разделов base.s27.
  await page.goto('./#/parent?tab=probe')
  await expect(page.locator('[data-probe=lesson] option')).not.toHaveCount(0)
  await page.locator('[data-probe=cup]').selectOption({ label: probe.cupOpt.sf })
  await page.getByRole('button', { name: probe.set, exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: probe.doneCup })).toBeVisible()
  await page.reload()
  await expect(page.locator('[data-probe=lesson] option')).not.toHaveCount(0)
  await page.locator('[data-probe=code]').fill('Э4.41')
  await page.locator('[data-probe=as-frame-cup]').click()
  await expect(page.getByRole('status').filter({ hasText: `${probe.frameDone} Э4.41` })).toBeVisible()
  await page.getByRole('link', { name: probe.go }).click()
  await expect(page).toHaveURL(/#\/home/)

  const starts = [
    { id: 'keepy', score: '35 ударов подряд', when: 'в четверг', goal: ru.base.keepy.goal },
    { id: 'mini', score: '2 победы подряд', when: '12 дн. назад', goal: ru.base.mini.goal.replace('{time}', '1:00') },
    { id: 'free', score: '2 из 5 · 0:47', when: 'во вторник', goal: ru.base.free.goal },
    { id: 'memo', score: '22 хода', when: '7 дн. назад', goal: ru.base.memo.goal },
    { id: 'keeper', score: '7 сейвов', when: 'в пятницу', goal: ru.base.keeper.goal },
  ]
  for (const item of starts) {
    await page.goto(`./#/base/${item.id}`)
    await page.reload()
    const side = page.locator('.side')
    const record = side.locator('.best')
    await expect(record).toBeVisible()
    await expect(side).toContainText(item.goal)
    await expect(record).toContainText(item.score)
    await expect(record).toContainText(item.when)
    await expect(record).not.toContainText('Сегодня: игра')
    await expect(record).not.toContainText('рекорд ·')
    if (item.id === 'keeper') await expect(record).not.toContainText('7 сейвов из 20')
  }

  await page.goto('./#/base/keepy')
  await page.reload()
  const side = page.locator('.side')
  const howTo = page.getByRole('button', { name: ru.base.fun.howTo, exact: true })
  const play = page.getByRole('button', { name: `${ru.learn.start.play} ${ru.kit.enter}`, exact: true })
  for (const action of ['click', 'Enter', 'Space'] as const) {
    for (const open of [true, false]) {
      if (action === 'click') await howTo.click()
      else {
        await howTo.focus()
        await page.keyboard.press(action)
      }
      await expect(howTo).toHaveAttribute('aria-expanded', String(open))
      if (open) await expect(side).toContainText(ru.base.keepy.lead)
      else await expect(side).not.toContainText(ru.base.keepy.lead)
      await expect(play).toBeVisible()
      await expect(page).toHaveURL(/#\/base\/keepy$/)
    }
  }
  await play.click()
  await expect(side).toContainText(ru.base.keepy.score)
  await expect(howTo).toHaveCount(0)
  expect(errors).toEqual([])
})
