/**
 * Звёзды, рекорд, лестница помощи (К1, ТЗ-4.1, 2.6, 2.9, 2.17): чистые функции без матча.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { assistOf, assistRules, backAfter, failsAfter, helpOf, isComeback, newStars, permille, presetOf, recordOf, restOffered, SOFT_THREE_STAR_PERMILLE, soften, starCeiling, starsOf, TWO_STAR_PERMILLE } from '../../src/engine/match';
import type { Help } from '../../src/engine/match';
import { introRules, starGoalText } from '../../src/screens/match/view';
import { courseLessons } from '../course/yard';
import { codeFiles, rel, withoutComments } from '../guards/lib';

const play = (correct: number, errors: number) => ({ correct, errors, keyErrors: {}, fingerErrors: {}, startedAt: 0, lastAt: 0, intervals: [] });
const res = (me: number, opp: number, correct = 1000, errors = 0) => ({ score: { me, opp }, play: play(correct, errors) });

/** Прямое списание звёзд в исходнике: отдельная операция или уменьшение текущего/полевого счётчика. */
function spendsStars(source: string): boolean {
  const code = withoutComments(source);
  return /\b(?:spend|debit)Stars\s*\(/.test(code)
    || /(?:\bstars|\.stars)\s*-=/.test(code)
    || /\bstars\s*=\s*[^;\n]*\bstars\s*-\s*/.test(code)
    || /\bstars\s*:\s*[^,\n}]*\bstars\s*-\s*/.test(code);
}

describe('К1: звёзды (ТЗ-4.1, 2.6)', () => {
  it('К1: победа ★, всухую ★★, всухую и точность ≥ 97 % — ★★★; граница 970‰ включена, 969‰ — нет', () => {
    // Ловит: сдвиг порога ★★★, звезду за ничью или поражение печатью, округление вверх (96,9 → 97).
    expect(starsOf(res(1, 1))).toBe(0);
    expect(starsOf(res(1, 2))).toBe(0);
    expect(starsOf(res(3, 1))).toBe(1);
    expect(starsOf(res(3, 0, 1000, 31))).toBe(2);
    expect(starsOf(res(3, 0, 970, 30))).toBe(3);
    expect(starsOf(res(3, 0, 969, 31))).toBe(2);
    expect(permille({ correct: 969, errors: 31 })).toBe(969);
  });

  it('К1: гол пенальти звёзд не меняет — их считают по печати: 3:1 печатью (с пенальти 4:1) — ★, 1:1 + пенальти — 0', () => {
    expect(starsOf(res(3, 1))).toBe(1);
    expect(starsOf(res(1, 1))).toBe(0);
  });

  it('К1: потолок помощи: «с запасом» и смягчение — ★★, «с тренером» — ★; чемпионат звёзд не даёт; новые — сверх лучшего', () => {
    expect(starsOf(res(3, 0), { assist: 'reserve' })).toBe(2);
    expect(starsOf(res(3, 0), { assist: 'coach' })).toBe(1);
    expect(starsOf(res(3, 0), { softened: true })).toBe(2);
    expect(starsOf(res(3, 0), { championship: true })).toBe(0);
    expect(newStars(3, 1)).toBe(2);
    expect(newStars(1, 3)).toBe(0);
  });

  it('К1 (074-Р1): starCeiling и лестница ★ / ★★ / ★★★ v2.5 по 4 пресетам и presetOf для старого профиля', () => {
    expect([1, 2, 3, 4, 5].map((r) => starCeiling(r, 'classic'))).toEqual([2, 3, 4, 5, 6]);
    expect([1, 2, 3, 4, 5].map((r) => starCeiling(r, 'custom'))).toEqual([2, 3, 4, 5, 6]);
    expect([1, 2, 3, 4, 5].map((r) => starCeiling(r, 'strict'))).toEqual([1, 1, 2, 2, 2]);
    expect([1, 2, 3, 4, 5].map((r) => starCeiling(r, 'soft'))).toEqual([null, null, null, null, null]);

    // Старый профиль без поля preset
    expect(presetOf(undefined)).toBe('classic');
    expect(presetOf({ goalMax: 0, concedeMin: 3, custom: false })).toBe('classic');
    expect(presetOf({ goalMax: 1, concedeMin: 4, custom: true })).toBe('custom');
    expect(presetOf({ goalMax: 1, concedeMin: 4, custom: false, preset: 'soft' })).toBe('soft');
    expect(presetOf({ goalMax: 0, concedeMin: 3, custom: false, preset: 'strict' })).toBe('strict');

    // classic: ★★ требует сухую победу + точность ≥ 970‰; ★★★ требует play.errors <= maxErrors
    expect(starsOf(res(3, 0, 969, 31), { maxErrors: 5, twoStarPermille: TWO_STAR_PERMILLE })).toBe(1);
    expect(starsOf(res(3, 0, 970, 6), { maxErrors: 5, twoStarPermille: TWO_STAR_PERMILLE })).toBe(2);
    expect(starsOf(res(3, 0, 995, 5), { maxErrors: 5, twoStarPermille: TWO_STAR_PERMILLE })).toBe(3);

    // soft: ★★ за сухую победу (twoStarPermille = 0), ★★★ за ≥ 975‰
    expect(starsOf(res(3, 0, 950, 50), { maxErrors: null, twoStarPermille: 0, threeStar: SOFT_THREE_STAR_PERMILLE / 1000 })).toBe(2);
    expect(starsOf(res(3, 0, 974, 26), { maxErrors: null, twoStarPermille: 0, threeStar: SOFT_THREE_STAR_PERMILLE / 1000 })).toBe(2);
    expect(starsOf(res(3, 0, 975, 25), { maxErrors: null, twoStarPermille: 0, threeStar: SOFT_THREE_STAR_PERMILLE / 1000 })).toBe(3);

    // strict: 1–2 строки → ≤ 1 ошибки на ★★★
    expect(starsOf(res(3, 0, 990, 2), { maxErrors: starCeiling(2, 'strict'), twoStarPermille: TWO_STAR_PERMILLE })).toBe(2);
    expect(starsOf(res(3, 0, 990, 1), { maxErrors: starCeiling(2, 'strict'), twoStarPermille: TWO_STAR_PERMILLE })).toBe(3);
  });

  it('ТЗ-4.2: в исходниках нет операции списания звёзд; страж узнаёт вызов, вычитание и присваивание с вычитанием', () => {
    // Ловит: появление spendStars/debitStars или уменьшение лучших звёзд урока при покупке, вехе и золоте ступени.
    expect(spendsStars('spendStars(course, 2);')).toBe(true);
    expect(spendsStars('mark.stars -= 1;')).toBe(true);
    expect(spendsStars('stars = stars - price;')).toBe(true);
    expect(spendsStars('const mark = { stars: stars - cost };')).toBe(true);
    expect(spendsStars('const gained = Math.max(0, stars - best);')).toBe(false);
    const offenders = codeFiles('src').filter((path) => spendsStars(readFileSync(path, 'utf8'))).map(rel);
    expect(offenders).toEqual([]);
  });
});

describe('К1: лестница помощи (ТЗ-2.9)', () => {
  it('К1: 1 — ничего; 2 — минута тренера; 3–4 — «с запасом»; 5+ — «с тренером»', () => {
    // Ловит: сдвиг ступеней (match.json: 2, 3, 5), помощь после 1-го провала.
    expect([0, 1, 2, 3, 4, 5, 9].map((n) => helpOf(n))).toEqual(['none', 'none', 'minute', 'reserve', 'reserve', 'coach', 'coach']);
    const helps: Help[] = ['none', 'minute', 'reserve', 'coach'];
    expect(helps.map(assistOf)).toEqual(['none', 'none', 'reserve', 'coach']);
    expect([2, 3].map((n) => restOffered(n))).toEqual([false, true]);
  });

  it('К1: правила при помощи: запас — c+1, тренер — g+1 и c+1; счётчик сбрасывается проходом, «вернуться» ставит и снимает помощь', () => {
    expect(assistRules({ g: 0, c: 3 }, 'none')).toEqual({ g: 0, c: 3 });
    expect(assistRules({ g: 0, c: 3 }, 'reserve')).toEqual({ g: 0, c: 4 });
    expect(assistRules({ g: 0, c: 3 }, 'coach')).toEqual({ g: 1, c: 4 });
    expect([failsAfter(2, false), failsAfter(4, true)]).toEqual([3, 0]);
    expect([backAfter(false, 'coach', true), backAfter(true, 'none', true), backAfter(true, 'coach', false)]).toEqual([true, false, true]);
  });

  it('К1: смягчение следующего урока — длины и пороги не слабее пройденного', () => {
    const a = courseLessons[0]!;
    const b = courseLessons[1]!;
    const out = soften({ ...b, g: 0, c: 2 }, { ...a, g: 1, c: 4 });
    expect(out).toMatchObject({ g: 1, c: 4, attacks: a.attacks, rows: a.rows, id: b.id });
  });

  it('К1: «Капитан вернулся!» — от 5 суток; без одной мс — нет; первого матча нет — нет', () => {
    const day = 86_400_000;
    expect([isComeback(0, 5 * day), isComeback(0, 5 * day - 1), isComeback(null, 9 * day)]).toEqual([true, false, false]);
  });
});

describe('К1: рекорд урока (ТЗ-2.17)', () => {
  it('К1: первый матч, побит, точнее при той же скорости, не побит, не засчитан', () => {
    // Ловит: путаницу «точнее прошлого» и «быстрее», рекорд от незасчитанного матча.
    const prev = { cpm: 100, permille: 900 };
    expect(recordOf(null, { cpm: 80, permille: 800 }, true)).toMatchObject({ kind: 'first', delta: 0 });
    expect(recordOf(prev, { cpm: 112, permille: 800 }, true)).toMatchObject({ kind: 'beaten', delta: 12 });
    expect(recordOf(prev, { cpm: 100, permille: 950 }, true)).toMatchObject({ kind: 'same', delta: 50 });
    expect(recordOf(prev, { cpm: 100, permille: 900 }, true)).toMatchObject({ kind: 'kept', best: prev });
    expect(recordOf(prev, { cpm: 90, permille: 990 }, true)).toMatchObject({ kind: 'kept', best: prev });
    expect(recordOf(prev, { cpm: 200, permille: 990 }, false)).toMatchObject({ kind: 'kept', best: prev });
    expect(recordOf(null, { cpm: 200, permille: 990 }, false)).toMatchObject({ kind: 'none', best: null });
  });
});

describe('К2 (074-Р3): динамический форматтер порогов вступления и цели ★★★', () => {
  it('К2: introRules форматирует 3 порога со склонением и скрывает сейв при concedeMin - goalMax <= 1', () => {
    // Ловит: хардкод «Без ошибок» при goalMax > 0, «1–1 ошибки» вместо «1 ошибка», лишний средний пункт при 1/2.
    expect(introRules({ goalMax: 0, concedeMin: 3 })).toEqual([
      { dot: 'goal', text: 'Без ошибок — гол' },
      { dot: 'save', text: '1–2 ошибки — вратарь отбил' },
      { dot: 'conceded', text: '3 и больше — гол соперника' },
    ]);
    expect(introRules({ goalMax: 1, concedeMin: 5 })).toEqual([
      { dot: 'goal', text: '0–1 ошибка — гол' },
      { dot: 'save', text: '2–4 ошибки — вратарь отбил' },
      { dot: 'conceded', text: '5 и больше — гол соперника' },
    ]);
    expect(introRules({ goalMax: 2, concedeMin: 6 })).toEqual([
      { dot: 'goal', text: '0–2 ошибки — гол' },
      { dot: 'save', text: '3–5 ошибок — вратарь отбил' },
      { dot: 'conceded', text: '6 и больше — гол соперника' },
    ]);
    expect(introRules({ goalMax: 0, concedeMin: 2 })).toEqual([
      { dot: 'goal', text: 'Без ошибок — гол' },
      { dot: 'save', text: '1 ошибка — вратарь отбил' },
      { dot: 'conceded', text: '2 и больше — гол соперника' },
    ]);
    expect(introRules({ goalMax: 1, concedeMin: 2 })).toEqual([
      { dot: 'goal', text: '0–1 ошибка — гол' },
      { dot: 'conceded', text: '2 и больше — гол соперника' },
    ]);
  });

  it('К2: starGoalText отражает starCeiling для classic/strict/soft/custom', () => {
    // Ловит: потерю пресета строгости или неверную формулировку ★★★ для soft / strict.
    expect(starGoalText(1, 'classic')).toBe('★★★ — до 2 ош.');
    expect(starGoalText(4, 'classic')).toBe('★★★ — до 5 ош.');
    expect(starGoalText(5, 'classic')).toBe('★★★ — до 6 ош.');
    expect(starGoalText(2, 'strict')).toBe('★★★ — до 1 ош.');
    expect(starGoalText(4, 'strict')).toBe('★★★ — до 2 ош.');
    expect(starGoalText(3, 'soft')).toBe('★★★ — от 97,5 %');
    expect(starGoalText(3, 'custom')).toBe('★★★ — до 4 ош.');
    // Явный снимок maxErrors из state.rules имеет приоритет над длиной одной нарезанной атаки (078 Т2)
    expect(starGoalText(2, 'classic', 5)).toBe('★★★ — до 5 ош.');
    expect(starGoalText(2, 'soft', null)).toBe('★★★ — от 97,5 %');
  });
});
