/**
 * Первый запуск для сквозных проверок (071 Т1 доправка): чистое хранилище → создание игрока (клуб, тренер) → Дом →
 * пропуск комикса «Новый клуб». Общее место для head.spec и path.spec: подписи кнопок — из `src/i18n/ru`.
 */
import { expect, type Page } from '@playwright/test'
import { ru } from '../../../src/i18n/ru'

/** От пустого хранилища до Дома с закрытым комиксом «Новый клуб» (он поверх Дома — задумано, не обход). */
export async function firstRun(page: Page, closeComic = true): Promise<void> {
  // чистое хранилище: новый контекст Playwright пуст; `#/` показывает заставку первого входа (072 Т36, Э9.02) → кнопка ведёт на `#/start?step=club`
  await page.goto('./')
  await page.getByRole('button', { name: ru.start.fresh.go }).click()
  await expect(page).toHaveURL(/#\/start/)
  await page.getByRole('button', { name: ru.start.club.save }).click()
  await page.getByRole('button', { name: ru.start.coach.pick }).click()
  await page.getByRole('button', { name: ru.start.coach.next }).click()
  await expect(page).toHaveURL(/#\/home/)
  if (closeComic) await page.getByRole('button', { name: ru.kit.skip }).click()
}
