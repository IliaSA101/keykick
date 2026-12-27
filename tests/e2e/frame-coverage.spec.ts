import { expect, test, type Locator, type Page } from '@playwright/test';
import coverage from './frame-coverage.json' with { type: 'json' };
import { checkComposition, type CompositionContract, type CompositionObservation } from './lib/frameCoverage';

type CoverageFrame = CompositionContract & {
  sheet: string;
  id: string;
  width: number;
  runner: 'smoke' | 'external-scoped' | 'external-qa';
  existing: string[];
};

const frames = coverage.frames as CoverageFrame[];

async function openFrame(page: Page, frame: CoverageFrame): Promise<{ root: Locator; scope: Locator; errors: string[] }> {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: frame.width, height: frame.width === 1024 ? 640 : 1080 });
  await page.goto(`#/f/${frame.code}`);
  const root = page.locator(`[data-frame="${frame.id}"]`);
  await expect(root).toBeVisible({ timeout: 10_000 });
  await expect(root).toHaveText(/\S/u, { timeout: 10_000 });
  await expect(page.locator('.match > .msg')).toHaveCount(0, { timeout: 10_000 });
  const scope = page.locator(frame.area);
  await expect(scope).toBeVisible();
  await expect(page.locator('.frame-stand__note')).toHaveCount(0);
  await expect(page.locator('.crash-layer')).toHaveCount(0);
  expect(errors).toEqual([]);
  return { root, scope, errors };
}

/** Изображения сравниваются по basename, действия — по доступной подписи с сохранением Enter/Esc. */
async function observe(scope: Locator): Promise<CompositionObservation> {
  const images = await scope.locator('img, image, feImage').evaluateAll((elements) => elements.map((element) => {
    const source = element.getAttribute('src') ?? element.getAttribute('href') ?? '';
    return (source.split(/[?#]/u)[0] ?? '').split('/').pop() ?? '';
  }));
  const actions = await scope.getByRole('button').evaluateAll((elements) => elements.map((element) => (
    element.getAttribute('aria-label') ?? (element as HTMLElement).innerText
  )));
  return { text: await scope.innerText(), images, actions };
}

for (const frame of frames.filter((candidate) => candidate.runner === 'smoke')) {
  const mode = frame.type === 'scoped' ? 'состав и открытие без сбоя' : 'только открытие без сбоя, не полный состав';
  test(`К4.2 ${frame.code} · ${frame.type} · ${mode}`, async ({ page }) => {
    // Ловит: исторический кадр больше не открывается, показывает служебную пометку или окно сбоя вместо экрана.
    const { scope } = await openFrame(page, frame);
    if (frame.type === 'scoped') await expect.poll(async () => checkComposition(frame, await observe(scope)), { timeout: 10_000 }).toEqual([]);
  });
}
