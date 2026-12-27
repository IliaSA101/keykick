/**
 * Сквозная геометрическая проверка `assertNoOverlap` на `1920` и `1024` (075 Т1, Орг-момент п. 2, 075-Р1 п. 2):
 * 0 px пересечения плавающих `CoachBubble` и плашек с интерактивными карточками + однострочность кнопок без переноса.
 * Вынесено в отдельный spec, чтобы не раздувать `tests/e2e/frame.spec.ts` (600/600 строк).
 */
import { expect, test } from '@playwright/test';
import { ru } from '../../src/i18n/ru';
import { assertNoOverlap } from './helpers/overlap';
import { firstRun } from './lib/firstRun';

const VIEWPORTS = [
  { width: 1920, height: 1080 },
  { width: 1024, height: 640 },
] as const;

test('К1 075-Т1: Дом и Карта Двора — 0 px пересечения CoachBubble с карточками и кнопки в 1 строку на 1920 и 1024', async ({
  browser,
  baseURL,
}) => {
  if (baseURL === undefined) throw new Error('baseURL не задан');
  const errors: string[] = [];

  for (const vp of VIEWPORTS) {
    const context = await browser.newContext({ baseURL, viewport: { width: vp.width, height: vp.height } });
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(String(e)));

    await firstRun(page);
    await expect(page.locator('.gocard')).toBeVisible();
    await expect(page.locator('.kb-bub')).toBeVisible();
    await assertNoOverlap(page, { label: `Дом ${vp.width} (реплика открыта)` });

    const closeBtn = page.locator('.kb-bub').getByRole('button', { name: ru.kit.close });
    await expect(closeBtn).toBeVisible();
    await closeBtn.click();
    await expect(page.locator('.kb-bub')).toHaveCount(0);
    await expect(page.locator('.kb-coach .ava')).toBeVisible();
    await assertNoOverlap(page, { label: `Дом ${vp.width} (тренер свёрнут)` });

    await page.goto('./#/map');
    await expect(page.locator('.gocard')).toBeVisible();
    await expect(page.locator('.kb-coach .ava')).toBeVisible();
    await assertNoOverlap(page, { label: `Карта ${vp.width}` });

    await context.close();
  }

  expect(errors).toEqual([]);
});

test('К1/К3/К5 075: База #/base и Родитель #/parent — 0 px пересечения CoachBubble и кнопки копий в 1 строку на 1920 и 1024', async ({
  browser,
  baseURL,
}) => {
  if (baseURL === undefined) throw new Error('baseURL не задан');
  const errors: string[] = [];

  for (const vp of VIEWPORTS) {
    const context = await browser.newContext({ baseURL, viewport: { width: vp.width, height: vp.height } });
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(String(e)));

    const baseCode = vp.width === 1024 ? 'Э4.02' : 'Э4.01';
    await page.goto(`#/f/${baseCode}`);
    await expect(page.locator('[data-frame="base.s6"]')).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('.kb-bub')).toBeVisible();
    await expect(page.locator('.lc').first()).toBeVisible();
    await assertNoOverlap(page, { label: `База ${vp.width} (реплика открыта)` });

    const closeBtn = page.locator('.kb-bub').getByRole('button', { name: ru.kit.close });
    await expect(closeBtn).toBeVisible();
    await closeBtn.click();
    await expect(page.locator('.kb-bub')).toHaveCount(0);
    await expect(page.locator('.kb-coach .ava')).toBeVisible();
    await assertNoOverlap(page, { label: `База ${vp.width} (тренер свёрнут)` });

    await page.goto('#/f/Э6.47');
    await expect(page.locator('[data-frame="parent.main"]')).toBeVisible({ timeout: 10_000 });
    const savesTab = page.getByRole('tab', { name: ru.parent.subtabs.saves });
    await expect(savesTab).toBeVisible();
    await savesTab.click();
    await expect(page.locator('#pa-copies')).toBeVisible();
    await assertNoOverlap(page, { label: `Родитель ${vp.width} (Файл и копии игрока)` });

    await context.close();
  }

  expect(errors).toEqual([]);
});
