/**
 * Проверка А графа вещей (пункт 0.4; tools/graph/lib.mjs, шаг — node tools/graph/check.mjs): чистые функции поиска
 * запретных имён и чтения ключа source вне readers, форма записей, храповик базы.
 */
import { describe, expect, it } from 'vitest';
import { compareToBase, fileAllowed, findIssues, mentions, validateAllow, validateThings, type Thing } from '../../tools/graph/lib.mjs';

const coach: Thing = {
  id: 'coach',
  source: 'club.coach',
  readers: ['src/engine/club/start.ts', 'src/art/'],
  forbid: ['coachFace', 'ru.kit.coachName'],
  routes: ['/home'],
  frames: [],
  decisions: ['ТЗ-9.1'],
  change: 'club.coach = "veteran"',
};
const file = (name: string, text: string) => ({ file: name, text });

describe('граф вещей — проверка А', () => {
  it('Ловит: запретное имя в чужом файле', () => {
    const found = findIssues([coach], [file('src/screens/map/MapScreen.vue', 'const face = coachFace')]);
    expect(found).toEqual(['forbid coach coachFace src/screens/map/MapScreen.vue']);
  });

  it('Ловит: запретное имя разрешённое место не трогает (файл и папка из readers, исключение с причиной)', () => {
    const files = [file('src/art/assets.ts', 'export const coachFace = 1'), file('src/engine/club/start.ts', 'ru.kit.coachName'), file('src/screens/x/X.vue', 'coachFace')];
    const allow = [{ thing: 'coach', file: 'src/screens/x/X.vue', reason: 'учебная игра — осознанно' }];
    expect(findIssues([coach], files, allow)).toEqual([]);
  });

  it('Ловит: имя как часть длинного идентификатора — не находка, а точное слово с точкой — находка', () => {
    expect(mentions('const coachFaceBig = 1', 'coachFace')).toBe(false);
    expect(mentions('ru.kit.coachName', 'ru.kit.coachName')).toBe(true);
    expect(mentions('xru.kit.coachName', 'ru.kit.coachName')).toBe(false);
  });

  it('Ловит: читатель source вне readers', () => {
    const found = findIssues([coach], [file('src/screens/map/MapScreen.vue', 'const c = save.club.coach')]);
    expect(found).toEqual(['reader coach src/screens/map/MapScreen.vue']);
    expect(findIssues([coach], [file('src/engine/club/start.ts', 'save.club.coach')])).toEqual([]);
  });

  it('Ловит: папка в readers покрывает вложенные файлы, но не соседей с похожим именем', () => {
    expect(fileAllowed('src/art/a/b.ts', ['src/art/'])).toBe(true);
    expect(fileAllowed('src/artist/b.ts', ['src/art/'])).toBe(false);
  });

  it('Ловит: база только опускается — новое красное, ушедшее подсказывает опустить', () => {
    const base = ['forbid coach coachFace a.vue', 'forbid coach coachFace b.vue'];
    expect(compareToBase(['forbid coach coachFace a.vue', 'forbid coach coachFace c.vue'], base)).toEqual({
      fresh: ['forbid coach coachFace c.vue'],
      fixed: ['forbid coach coachFace b.vue'],
    });
    expect(compareToBase(base, base)).toEqual({ fresh: [], fixed: [] });
  });

  it('Ловит: запись вещи без поля или с повторным id, исключение без причины', () => {
    expect(() => validateThings([coach, coach])).toThrow(/id повторяется/);
    expect(() => validateThings([{ id: 'x', source: null }])).toThrow(/нет поля readers/);
    expect(validateThings([coach])).toHaveLength(1);
    expect(() => validateAllow({ allow: [{ thing: 'coach', file: 'a.vue', reason: ' ' }] })).toThrow(/reason/);
  });
});
