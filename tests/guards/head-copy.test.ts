/**
 * Страж «копии шапки» (071 Т1, О8 «одинаковое — из одного места»): вид Дома и мечту для строки экрана считает только `app/head`.
 * Экран, зовущий `homeView(` или `dreamText(` сам, — это снова своя копия шапки: числа разойдутся с Домом (Г.32, Г.37).
 * Лежит черновиком в `tests/_draft071/`; перенос — в `tests/guards/head-copy.test.ts` (импорт `../guards/lib` годится в обоих местах).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { codeFiles, rel, withoutComments } from './lib';

const PATTERN = /\b(homeView|dreamText)\(/;
/** Где можно: само место (`app/head`), движок (определение `homeView`), определение `dreamText` в `texts.ts`. */
const ALLOWED = ['src/app/head/', 'src/engine/', 'src/app/home/texts.ts'];
const outside = (file: string, source: string): boolean => !ALLOWED.some((a) => (a.endsWith('/') ? file.startsWith(a) : file === a)) && PATTERN.test(withoutComments(source));

describe('копия шапки не вернулась (071 Т1)', () => {
  const files = codeFiles('src');

  it('страж видит код и узнаёт копию в строке-образце', () => {
    expect(files.length).toBeGreaterThan(50);
    expect(outside('src/screens/map/MapScreen.vue', 'const hv = computed(() => homeView(input.value));')).toBe(true);
    expect(outside('src/screens/cup/CupScreen.vue', 'const dream = dreamText(head.value);')).toBe(true);
    expect(outside('src/app/head/useHead.ts', 'const view = homeView(input);')).toBe(false);
    expect(outside('src/screens/map/MapScreen.vue', '// раньше здесь был homeView(input)\nconst x = 1;')).toBe(false);
  });

  it('Ловит: копия шапки вернулась — вне app/head, движка и texts.ts нет вызовов homeView( и dreamText(', () => {
    const bad = files.filter((p) => outside(rel(p), readFileSync(p, 'utf8')));
    expect(bad.map(rel)).toEqual([]);
  });
});
