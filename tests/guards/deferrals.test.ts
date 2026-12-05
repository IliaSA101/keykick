/**
 * Страж отсрочек (пункт 0.5, решение владельца О3 20.11): слова отсрочки в комментарии `src/**`, в тексте `src/i18n/**`
 * или в строке развилки `docs/specs/**` без ссылки на пункт — красное. Нынешние лежат в `deferrals-baseline.json` с `why`;
 * база только худеет: исправленное, но оставшееся в базе, тоже красное.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { codeFiles, rel, root, walk } from '../guards/lib';

/** Приметы отсрочки в коде и текстах. Обычные «потом/позже» в смысле порядка действий — не отсрочка и не ловятся. */
export const SRC_MARK =
  /(\bTODO\b|\bFIXME\b|когда будет|когда появится|волн[аы]? \d+ добав|добавим|добавит Т\d+|пока[^.;]{0,40}заглушк|заглушк[аи]? «скоро»|пока не готов|пока нет полей|пока не помним|ещё строится|файлов-вызывающих ещё нет|тихую перезагрузку|позже, когда|«строится»|Район строится|игра строится|адреса-заглушки)/i;
/** Приметы в строке развилки спеки: кавычечное «позже», «б) позже», обещания «добавит/добавим», «когда будет». */
export const SPEC_MARK = /(б\) позже|Р\d+ «позже»|\bпозже\)|когда будет|когда появится|(волн[аы]? \d+|\bТ\d+) добавит|позже, когда|\bTODO\b|\bFIXME\b|пока заглушк|ракурсы — когда)/i;
/** Ссылка на пункт: очередь, список работ, ворота Г.N. */
export const REF = /(очередь п\.? ?\d+|worklist \d+\.\d+|Г\.\d+)/i;

type Hit = { key: string; where: string };

/** Комментарии (`//`, блок, `<!-- -->`) в коде и любая строка в `src/i18n/**`; ссылка допустима в окне ±2 строки. */
export function srcHits(files: { path: string; text: string }[]): Hit[] {
  const out: Hit[] = [];
  for (const { path, text } of files) {
    const lines = text.split('\n');
    const i18n = path.startsWith('src/i18n/');
    let inBlock = false;
    lines.forEach((line, i) => {
      let c: string | null;
      if (inBlock) {
        c = line;
        if (line.includes('*/')) inBlock = false;
      } else if (line.includes('/*') && !line.includes('*/')) {
        c = line;
        inBlock = true;
      } else {
        const m = line.match(/(\/\*.*\*\/|(?<![:'"`])\/\/.*$|<!--.*-->)/);
        c = m ? m[0] : i18n ? line : null;
      }
      if (c === null || !SRC_MARK.test(c)) return;
      if (REF.test(lines.slice(Math.max(0, i - 2), i + 3).join('\n'))) return;
      out.push({ key: `${path}::${line.trim()}`, where: `${path}:${i + 1}` });
    });
  }
  return out;
}

/** Строки таблиц развилок (`| 068-Р88 |`, `| 2.12 |`) со словами отсрочки; ссылка — в той же строке. */
export function specHits(files: { path: string; text: string }[]): Hit[] {
  const out: Hit[] = [];
  for (const { path, text } of files) {
    text.split('\n').forEach((line, i) => {
      const id = line.match(/^\|\s*((?:\d{3}-[РВ][0-9а-я]+)|(?:\d+\.\d+))\s*\|/)?.[1];
      if (!id || !SPEC_MARK.test(line) || REF.test(line)) return;
      out.push({ key: `${path}::${id}`, where: `${path}:${i + 1}` });
    });
  }
  return out;
}

const read = (p: string) => ({ path: rel(p), text: readFileSync(p, 'utf8') });
const srcFiles = () => codeFiles('src').map(read);
const specFiles = () => walk(join(root, 'docs/specs')).filter((p) => p.endsWith('.md')).map(read);
const baseline = (JSON.parse(
  readFileSync(join(import.meta.dirname, 'deferrals-baseline.json'), 'utf8'),
) as { items: { key: string; why: string }[] }).items;
const known = new Set(baseline.map((b) => b.key));
const live = () => [...srcHits(srcFiles()), ...specHits(specFiles())];

describe('страж отсрочек (О3)', () => {
  // Ловит: новую отсрочку (слова примет в комментарии src, тексте i18n, строке развилки спеки) без ссылки на пункт очереди/списка работ/ворота.
  // Что не ловит: отсрочку другими словами; ссылку, которая ведёт в никуда (существование пункта не сверяется); отсрочку в .json контента и в прозе спеки вне таблиц развилок.
  it('новая отсрочка без ссылки на пункт — красное', () => {
    const fresh = live().filter((h) => !known.has(h.key));
    expect(fresh.map((h) => `${h.where} — допиши «очередь п. N» / «worklist 1.x» / «Г.N»`)).toEqual([]);
  });

  // Ловит: запись базы, которую уже исправили (ссылку дописали, слово убрали), но из базы не вычеркнули — база только худеет.
  // Что не ловит: запись, у которой изменился только текст строки (она тогда считается новой отсрочкой — первый тест).
  it('исправленное не остаётся в базе', () => {
    const now = new Set(live().map((h) => h.key));
    expect(baseline.filter((b) => !now.has(b.key)).map((b) => b.key)).toEqual([]);
  });

  // Ловит: запись базы без причины или с причиной «не ссылка» (нужна ссылка на пункт или «разово: отменено — причина»); дубли ключей.
  // Что не ловит: верность самой причины.
  it('у каждой записи базы есть why: ссылка или «разово: отменено — причина»', () => {
    const bad = baseline.filter((b) => !(REF.test(b.why) || /^разово: отменено — .{8,}/.test(b.why)));
    expect(bad.map((b) => b.key)).toEqual([]);
    expect(known.size).toBe(baseline.length);
  });

  // Ловит: примету, которую регулярка перестала узнавать (ложное «зелёное»), и ссылку, которая перестала засчитываться.
  // Что не ловит: новые слова отсрочки, которых нет в списке примет.
  it('самопроверка примет и ссылок', () => {
    const f = (text: string) => srcHits([{ path: 'src/x.ts', text }]).length;
    expect(f('// волна 5 добавит праздник')).toBe(1);
    expect(f('// волна 5 добавит праздник (очередь п. 12)')).toBe(0);
    expect(f('// TODO потом\n// worklist 1.7')).toBe(0);
    expect(f('// сначала разминка, потом матч')).toBe(0);
    expect(srcHits([{ path: 'src/i18n/ru/a.ts', text: "x: 'Район строится'," }]).length).toBe(1);
    expect(specHits([{ path: 'docs/specs/a.md', text: '| 070-Р1 | вопрос | б) позже | |' }]).length).toBe(1);
    expect(specHits([{ path: 'docs/specs/a.md', text: '| 070-Р1 | вопрос | б) позже (очередь п. 3) | |' }]).length).toBe(0);
  });
});
