/**
 * Страж К1 (069 Т1): маршрут стенда кадра и блок оснастки — только под `NEXT_TOOLS`. Черновик субагента: главная переносит в
 * `tests/guards/e1.test.ts` (папка закрыта хуком для субагентов).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { codeFiles, rel, root, withoutComments } from './lib';

/** Файлы, которые импортируют модуль по пути (статически или `import()`), — не по слову в тексте. */
function importers(files: Array<[string, string]>, name: string): string[] {
  const re = new RegExp(`(from|import)\\s*\\(?\\s*['"][^'"]*/${name}(\\.vue|\\.ts)?['"]`);
  return files.filter(([, src]) => re.test(withoutComments(src))).map(([p]) => p);
}

describe('оснастка /next/ — только под NEXT_TOOLS (069 К1, как С5)', () => {
  const files = codeFiles('src').map((p) => [rel(p), readFileSync(p, 'utf8')] as [string, string]);
  const code = (path: string): string => withoutComments(readFileSync(join(root, path), 'utf8'));

  it('страж видит нарушение: импорт стенда вне условия', () => {
    expect(importers([['a.ts', "const s = () => import('../screens/frame/FrameStand.vue');"]], 'FrameStand')).toEqual(['a.ts']);
    expect(importers([['b.ts', "const t = 'FrameStand'; // frameSession"]], 'FrameStand')).toEqual([]);
  });

  it('NEXT_TOOLS — одно выражение: DEV или канал next (иначе в выпуске не свернётся)', () => {
    // Ловит: правку переключателя, после которой в выпуске оснастка включается (ветка не сворачивается).
    expect(code('src/app/release/tools.ts')).toMatch(/NEXT_TOOLS[^=]*=\s*__NEXT_TOOLS__\s*;/);
  });

  it('FrameStand подключает только роутер, и оба маршрута — под NEXT_TOOLS', () => {
    // Ловит: импорт стенда кадра из экрана, оболочки или main.ts в обход условия — стенд попал бы в выпускную сборку.
    expect(importers(files, 'FrameStand')).toEqual(['src/app/router/routes.ts']);
    const routes = code('src/app/router/routes.ts');
    const gated = /__NEXT_TOOLS__\s*\?\s*\[([\s\S]*?)\]\s*:\s*\[\]/.exec(routes)?.[1] ?? '';
    expect(gated).toContain("path: '/f/:code'");
    expect(gated).toContain("path: '/dev/frame/:id'");
    expect(gated.match(/FrameStand\.vue/g)).toHaveLength(2);
    expect(routes.replace(gated, '')).not.toMatch(/FrameStand/);
  });

  it('frameSession и блок оснастки в main.ts и маршрутах — только за NEXT_TOOLS', () => {
    // Ловит: статический импорт frameSession в main.ts — чанк кадра приехал бы в выпуск.
    const main = code('src/main.ts');
    expect(main).not.toMatch(/import\s[^;]*frameSession/);
    expect(main).toMatch(/__NEXT_TOOLS__\s*&&\s*isFrameRoute\([^)]*\)\)\s*setSession\(await \(await import\('\.\/screens\/frame\/frameSession'\)\)/);
    for (const name of ['ProbeBlock', 'ProbeReport']) {
      for (const p of importers(files, name)) expect(code(p), `${p}: ${name}`).toMatch(/NEXT_TOOLS/);
    }
  });
});
