/**
 * Стражи 070 Т3 (К3, Д1.3): «обещание = правило» и запретные имена тренеров. ЧЕРНОВИК: главная переносит в tests/guards/.
 * Текст интерфейса, обещающий действие или условие («станет …», «откроется после …», «завтра»), должен иметь строку в
 * `promises.json`: имя теста, проверяющего это правило, либо `null` и пункт списка работ (`docs/progress/worklist.json`),
 * Г.N из `docs/progress/owner-open.md` или «волна 4». Имена тренеров из `content/coach.json` в `src/i18n/**` и
 * `src/screens/**` — только в базе `names` (Г.44); база убывает починкой.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import coach from '../../src/content/coach.json';
import { ru } from '../../src/i18n/ru';
import table from './promises.json';
import { codeFiles, rel, root, withoutComments } from '../guards/lib';

type Row = { test: string | null; why?: string };
const promises = table.promises as Record<string, Row>;
const names = table.names as Record<string, { why: string }>;

/** Слова-приметы обещания: что-то станет, откроется, придёт, будет; условие «после N»; «завтра», «в другой день». */
export const PROMISE_WORDS =
  /станет|станут|откро|придёт|придут|получишь|получите|будет|будут|после \{?\d|после \{n|в другой день|на следующий день|завтра|появится|появятся|вернётся|наступит|дадим|выдадим|засчитается|сгорит/;

/** Все строки `ru` с путём-ключом вида `home.locks.school`. */
export function flatten(o: unknown, path = '', out: Record<string, string> = {}): Record<string, string> {
  if (typeof o === 'string') out[path] = o;
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) flatten(v, path ? `${path}.${k}` : k, out);
  return out;
}

/** Ключи с приметой обещания. */
export const promiseKeys = (flat: Record<string, string>): string[] => Object.keys(flat).filter((k) => PROMISE_WORDS.test(flat[k] ?? ''));

/** Тест `<файл> › <начало названия>` существует: файл есть, в нём `it(`/`it.fails(`/`test(` с таким названием. */
export function testExists(ref: string): boolean {
  const [file, title] = ref.split(' › ');
  if (!file || !title || !existsSync(join(root, file))) return false;
  const src = readFileSync(join(root, file), 'utf8');
  return src.split('\n').some((l) => /\b(it|test)(\.fails)?\(\s*['"`]/.test(l) && l.includes(title));
}

const worklistIds = new Set((JSON.parse(readFileSync(join(root, 'docs/progress/worklist.json'), 'utf8')) as { items: { id: string }[] }).items.map((i) => i.id));
const whyOk = (w: string | undefined): boolean => w !== undefined && (/^Г\.\d+$/.test(w) || w === 'волна 4' || worklistIds.has(w));

const flat = flatten(ru);

describe('обещание = правило (070 К3)', () => {
  it('у каждого текста с приметой обещания есть строка в promises.json', () => {
    // Ловит: новый текст «станет / откроется после / завтра» без проверки и без записи в таблицу — обещание, которое никто не держит.
    const missing = promiseKeys(flat).filter((k) => !(k in promises));
    expect(missing).toEqual([]);
  });

  it('страж видит нарушение: примета есть, строки нет', () => {
    // Ловит: страж, который молча пропускает любые тексты (регулярка или обход сломаны).
    const fake = { 'x.y': 'Это станет золотым', 'x.z': 'Просто текст' };
    expect(promiseKeys(fake)).toEqual(['x.y']);
    expect(promiseKeys(flat).length).toBeGreaterThan(20);
  });

  it('строка таблицы указывает на существующий ключ i18n', () => {
    // Ловит: переименованный или снятый текст, оставшийся в таблице («мёртвая» запись).
    expect(Object.keys(promises).filter((k) => !(k in flat))).toEqual([]);
  });

  it('строка таблицы — тест, который есть, или null с пунктом списка работ / Г.N / «волна 4»', () => {
    // Ловит: ссылка на несуществующий или переименованный тест; null без причины.
    const bad = Object.entries(promises)
      .filter(([, r]) => (r.test === null ? !whyOk(r.why) : !testExists(r.test)))
      .map(([k, r]) => `${k}: ${r.test ?? r.why ?? '—'}`);
    expect(bad).toEqual([]);
  });

  it('ссылки на тесты ловят подмену: несуществующий файл и название не проходят', () => {
    // Ловит: проверка существования теста, которая всегда истинна.
    expect(testExists('tests/guards/promises.test.ts › обещание = правило (070 К3)')).toBe(false);
    expect(testExists('tests/нет-такого.test.ts › что угодно')).toBe(false);
    expect(testExists('tests/guards/promises.test.ts › страж видит нарушение: примета есть')).toBe(true);
  });
});

describe('имена тренеров в тексте (070 К3, Г.44)', () => {
  /** Короткие имена из `coach.json`: «Тренер Макс» → «Макс». */
  const firstNames = (coach as { coaches: { name: string }[] }).coaches.map((c) => c.name.replace(/^Тренер\s+/, ''));
  const nameRe = new RegExp(`(?<![А-Яа-яЁё])(${firstNames.join('|')})(?![А-Яа-яЁё])`);
  const files = [...codeFiles('src/i18n'), ...codeFiles('src/screens')];
  const withNames = (f: string): boolean => nameRe.test(withoutComments(readFileSync(f, 'utf8')));

  it('имена тренеров — только в базе names (Г.44)', () => {
    // Ловит: имя тренера «Макс» зашито в текст, хотя тренера выбирает игрок (Г.44) — у других тренеров приветствие чужое.
    const bad = files.filter((f) => withNames(f) && !(rel(f) in names)).map(rel);
    expect(bad).toEqual([]);
  });

  it('исправленное, но оставшееся в базе — красное', () => {
    // Ловит: файл починен, а запись в базе осталась — база должна убывать.
    const stale = Object.keys(names).filter((f) => !existsSync(join(root, f)) || !withNames(join(root, f)));
    expect(stale).toEqual([]);
    expect(Object.values(names).every((n) => n.why === 'Г.44')).toBe(true);
  });

  it('страж видит имя: регулярка находит «Макс», не находит «Максимум»', () => {
    // Ловит: регулярка, которая не видит имя или ловит слова с тем же началом.
    expect(nameRe.test('Я Макс, тренер')).toBe(true);
    expect(nameRe.test('Максимум очков')).toBe(false);
  });
});
