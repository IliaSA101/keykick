import { expect, type Page } from '@playwright/test'
import { ru } from '../../../src/i18n/ru'
import { firstRun } from './firstRun'

/** Позиция курсора в текущей строке набора по месту клетки среди соседей. */
export const cursorPos = (page: Page): Promise<number> => page.locator('.plate .row.cur .c.cur').evaluate((el) => [...(el.parentElement?.children ?? [])].indexOf(el))

export async function startMatch(page: Page): Promise<void> {
  const help = page.getByRole('heading', { name: ru.handsHelp.title, exact: true })
  const start = page.getByRole('button', { name: new RegExp(ru.match.intro.start) })
  await expect(help.or(start).first()).toBeVisible()
  if (await help.isVisible()) {
    await page.keyboard.press('Escape')
    await expect(help).toHaveCount(0)
  }
  await start.click()
}

/** Настоящий матч на первой строке разминки; вступление уже подтверждено мышью. */
export async function openMatch(page: Page): Promise<void> {
  await firstRun(page)
  await page.getByRole('button', { name: ru.home.go }).click()
  await expect(page).toHaveURL(/#\/match/, { timeout: 10_000 })
  await startMatch(page)
  await expect(page.locator('.plate .row.cur .c.cur')).toBeVisible()
}
