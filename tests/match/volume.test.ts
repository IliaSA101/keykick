/**
 * Тесты 078 Т2 (Момент 10): блок «Ритм и объём атак» с дроблением атак без потери методики.
 * Проверяют: 100 % сохранение авторских строк в `shortAttacks`, сохранность паттернов `'AABBC'` после `pickBlock`,
 * фолбэк `attack.ts`, `onHalf2 → planSecondHalf`, `penaltyDue <= 1` за матч, нетронутый `cupRecipe` Кубка,
 * пересчёт `g/c` и потолка `★★★` (`starCeilingForVolume` / `MatchWindows`), сохранение полей объёма в мутаторах `rules.ts` и `parent/view.ts`.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { comebackLesson, prepareLessonRun } from '../../src/app/match/run';
import { cupLesson } from '../../src/engine/cup/lesson';
import { formDef } from '../../src/engine/form/section';
import {
  classicAttackThresholds,
  customSettings,
  emptyMatch,
  matchDef,
  methodSettings,
  presetRules,
  starCeilingForVolume,
  starRulesOf,
  step,
  VOLUME_PCTS,
  VOLUME_PRESETS,
  volumeOf,
  type MatchSettings,
  type RunningMatch,
} from '../../src/engine/match';
import {
  canStepAttackRows,
  canStepVolumePct,
  methodStep,
  presetStep,
  stepAttackRows,
  stepRule,
  stepVolumePct,
  volumePresetStep,
} from '../../src/engine/parent/view';
import { planLesson, planSecondHalf } from '../../src/engine/plan';
import { makeCourseHalf, makeExtraAttack, wrapRows } from '../../src/engine/plan/attack';
import type { CourseLesson } from '../../src/engine/plan/lesson';
import { lessonVolumeBase, MAX_HALF_ATTACKS, MIN_SHORT_HALF_ATTACKS, recipeExtra, recipeHalf, reshapeHalfRows, volumeLayout, type LessonVolume } from '../../src/engine/plan/recipes';
import { findChar } from '../../src/engine/typing/keymap';
import { starGoalText } from '../../src/screens/match/view';
import { courseLessons, dictionary, keymap } from '../course/yard';

const yard: CourseLesson[] = courseLessons.filter((l) => l.league === 'yard');
const lessonByNo = (n: number): CourseLesson => yard.find((l) => l.n === n)!;

/** Набирает всю текущую строку матча без ошибок (чистые нажатия через `keymap`). */
function typeCleanLine(s: RunningMatch, t0: number): { state: RunningMatch; t: number; penalties: number } {
  let cur = s;
  let t = t0;
  let penalties = 0;
  const target = cur.typing?.text ?? '';
  for (const ch of target) {
    const hit = findChar(cur.keymap, cur.layout, ch);
    if (!hit) throw new Error(`no key for '${ch}'`);
    t += 80;
    const out = step(cur, { type: 'key', code: hit.key.code, key: ch, t });
    if (out.state.phase === 'idle') throw new Error('unexpected idle');
    cur = out.state;
    if (out.effects.some((e) => e.kind === 'penalty')) penalties += 1;
  }
  return { state: cur, t, penalties };
}

describe('К1 (078 Т2): shortAttacks сохраняет 100 % авторских строк и режет на короткие атаки (1–2 строки, 4..8 в тайме)', () => {
  const shortVol: LessonVolume = { preset: 'shortAttacks', maxAttackRows: 2, volumePct: 100 };

  it('К1: на всех 32 уроках Двора shortAttacks сохраняет 100 % авторских строк, 1–2 строки на атаку, 4..8 атак в тайме', () => {
    // Ловит: потерю авторских строк рецепта, склейку > 2 строк, выход за потолок 8 атак или < 4 атак на 1-строчных уроках.
    for (const l of yard) {
      const sliced: CourseLesson = { ...l, volume: shortVol };
      for (const second of [false, true]) {
        const orig = recipeHalf(l, 7, keymap, undefined, second)!;
        const cut = recipeHalf(sliced, 7, keymap, undefined, second)!;
        expect(cut.length, `${l.id} half${second ? 2 : 1}`).toBeGreaterThanOrEqual(MIN_SHORT_HALF_ATTACKS);
        expect(cut.length, `${l.id} half${second ? 2 : 1}`).toBeLessThanOrEqual(MAX_HALF_ATTACKS);
        for (const rows of cut) {
          expect(rows.length, `${l.id} row len`).toBeGreaterThanOrEqual(1);
          expect(rows.length, `${l.id} row len`).toBeLessThanOrEqual(2);
        }
        const origFlat = orig.flat();
        const cutFlat = cut.flat();
        if (l.rows >= 2) {
          expect(cutFlat, `${l.id} 100% строк`).toEqual(origFlat);
        } else {
          // 1-строчный урок: все 3 авторские строки идут первыми, 4-я добирает минимум 4 атак в тайме.
          expect(cutFlat.slice(0, origFlat.length), `${l.id} все авторские строки`).toEqual(origFlat);
          expect(cut.length).toBe(4);
        }
      }
      const ex = recipeExtra(sliced, 7, keymap)!;
      expect(ex.length).toBeGreaterThanOrEqual(1);
      expect(ex.length).toBeLessThanOrEqual(2);
    }
  });

  it('К2 (P0-3): паттерны AABBC / ABABC разворачиваются ДО нарезки и масштабирования — парность строк не ломается', () => {
    // Ловит: переупаковку сырых слотов рецепта до `pickBlock`, разрушающую паттерн `'AABBC'`.
    const base = lessonByNo(9);
    const patternLesson: CourseLesson = {
      ...base,
      rows: 5,
      attempt: 2,
      recipe: {
        rows: 5,
        warmup: [[['аа оо', 'оо аа']]],
        half1: [
          [['ао ао', 'оа оа'], ['вл вл', 'лв лв'], ['ыд ыд', 'ды ды']],
          [['ад ад', 'да да'], ['ол ол', 'ло ло'], ['ва ва', 'ав ав']],
          [['ав ав', 'ва ва'], ['од од', 'до до'], ['ла ла', 'ал ал'], ['ды ды', 'ыд ыд'], ['фа фа', 'аф аф']],
        ],
        half2: [
          [['оа оа', 'ао ао'], ['лв лв', 'вл вл'], ['ды ды', 'ыд ыд']],
          [['да да', 'ад ад'], ['ло ло', 'ол ол'], ['ав ав', 'ва ва']],
          [['ва ва', 'ав ав'], ['до до', 'од од'], ['ал ал', 'ла ла'], ['ыд ыд', 'ды ды'], ['аф аф', 'фа фа']],
        ],
        extra: [['ао ао', 'оа оа'], ['вл вл', 'лв лв'], ['ыд ыд', 'ды ды']],
        patterns: {
          half1: ['AABBC', 'ABABC', 'ABCDE'],
          half2: ['AABBC', 'ABABC', 'ABCDE'],
          extra: 'AABBC',
        },
      },
    };
    const orig = recipeHalf(patternLesson, 42, keymap, undefined, false)!;
    expect(orig[0]![0]).toBe(orig[0]![1]);
    expect(orig[0]![2]).toBe(orig[0]![3]);

    const cut = recipeHalf({ ...patternLesson, volume: shortVol }, 42, keymap, undefined, false)!;
    expect(cut.length).toBe(8);
    expect(cut.flat()).toEqual(orig.flat());
    // Первая атака после нарезки по 2 строки хранит пару A-A, вторая — B-B.
    expect(cut[0]![0]).toBe(cut[0]![1]);
    expect(cut[1]![0]).toBe(cut[1]![1]);

    // Масштабирование 70 % и 160 % не падает; 160 % сохраняет 100 % исходных строк и добирает хвост.
    const compact = recipeHalf({ ...patternLesson, volume: { preset: 'compact', maxAttackRows: null, volumePct: 70 } }, 42, keymap, undefined, false)!;
    const intensive = recipeHalf({ ...patternLesson, volume: { preset: 'intensive', maxAttackRows: null, volumePct: 160 } }, 42, keymap, undefined, false)!;
    expect(compact.flat().length).toBeLessThan(orig.flat().length);
    expect(compact.flat()[0]).toBe(orig.flat()[0]);
    expect(compact.flat().at(-1)).toBe(orig.flat().at(-1));
    expect(intensive.flat().length).toBeGreaterThan(orig.flat().length);
    expect(intensive.flat().slice(0, orig.flat().length)).toEqual(orig.flat());
  });

  it('К3: фолбэк-генератор (attack.ts без recipe) поддерживает shortAttacks, compact и intensive', () => {
    // Ловит: неработающий объём на будущих лигах или уроках без `recipes.json`.
    const noRecipe: CourseLesson = { ...lessonByNo(9) };
    delete noRecipe.recipe;
    const shortHalf = makeCourseHalf({ ...noRecipe, volume: shortVol }, dictionary, keymap, 11);
    expect(shortHalf.length).toBeGreaterThanOrEqual(4);
    expect(shortHalf.length).toBeLessThanOrEqual(MAX_HALF_ATTACKS);
    for (const line of shortHalf) {
      expect(wrapRows(line, noRecipe.rowWidth).length).toBeLessThanOrEqual(2);
    }
    const extraShort = makeExtraAttack({ ...noRecipe, volume: shortVol }, dictionary, keymap, 11);
    expect(wrapRows(extraShort, noRecipe.rowWidth).length).toBeLessThanOrEqual(2);

    const compactHalf = makeCourseHalf({ ...noRecipe, volume: { preset: 'compact', maxAttackRows: null, volumePct: 70 } }, dictionary, keymap, 11);
    const intensiveHalf = makeCourseHalf({ ...noRecipe, volume: { preset: 'intensive', maxAttackRows: null, volumePct: 160 } }, dictionary, keymap, 11);
    const countRows = (arr: string[]) => arr.reduce((acc, l) => acc + wrapRows(l, noRecipe.rowWidth).length, 0);
    expect(countRows(compactHalf)).toBeLessThan(countRows(intensiveHalf));
  });
});

describe('К4 (078 Т2): полный матч с shortAttacks — onHalf2, penaltyDue <= 1, нетронутый Кубок', () => {
  it('К4: prepareLessonRun → 1-й тайм → перерыв → onHalf2 (planSecondHalf) → 2-й тайм сохраняет нарезку и даёт ровно 1 пенальти', () => {
    // Ловит: потерю `lesson.volume` на пересборке 2-го тайма (`onHalf2`) или повторное пенальти на 6 атаках 2-го тайма.
    const l9 = lessonByNo(9); // 4 строки × 3 атаки = 12 строк/тайм
    const sections = {
      match: { data: { goalMax: 1, concedeMin: 4, custom: false, preset: 'classic', volumePreset: 'shortAttacks' } satisfies MatchSettings },
      'course:ru': { data: { current: l9.id, lessons: { [l9.id]: { tries: 1 } }, archive: {}, leaguesDone: {} } },
    };
    const run = prepareLessonRun(l9, 123, sections);
    expect(run.state.phase).toBe('half1');
    if (run.state.phase === 'idle') throw new Error('expected running match');

    const h1 = run.state.plan.filter((a) => a.phase === 'half1');
    const h2Before = run.state.plan.filter((a) => a.phase === 'half2');
    expect(h1).toHaveLength(6);
    expect(h2Before).toHaveLength(6);
    expect(h1.every((a) => a.rows.length === 2)).toBe(true);
    expect(run.state.rules.goalMax).toBe(1);
    expect(run.state.rules.concedeMin).toBe(4);
    expect(run.state.rules.maxErrors).toBe(5);

    // Проходим весь 1-й тайм чисто до перерыва
    let cur: RunningMatch = run.state;
    let t = 1000;
    let penalties = 0;
    while (cur.phase === 'half1') {
      const done = typeCleanLine(cur, t);
      cur = done.state;
      t = done.t;
      penalties += done.penalties;
    }
    expect(cur.phase).toBe('break');
    expect(penalties).toBe(0);

    // Переход во 2-й тайм пересобирает план через planSecondHalf — нарезка 6 × 2 должна сохраниться!
    t += 6000;
    const afterBreak = step(cur, { type: 'half2', t, source: 'pointer' });
    if (afterBreak.state.phase === 'idle') throw new Error('expected running');
    cur = afterBreak.state;
    const h2After = cur.plan.filter((a) => a.phase === 'half2');
    expect(h2After).toHaveLength(6);
    expect(h2After.every((a) => a.rows.length === 2)).toBe(true);

    // Доигрываем весь 2-й тайм чисто: 6 чистых голов, но пенальти строго <= 1 за весь матч!
    while (cur.phase === 'half2' || cur.phase === 'penalty') {
      if (cur.phase === 'penalty') {
        t += 500;
        const pOut = step(cur, { type: 'penalty', t, answer: 'hit' });
        if (pOut.state.phase === 'idle') throw new Error('expected running');
        cur = pOut.state;
        continue;
      }
      const done = typeCleanLine(cur, t);
      cur = done.state;
      t = done.t;
      penalties += done.penalties;
    }
    expect(cur.phase).toBe('result');
    expect(penalties).toBe(1);
    expect(cur.half2.me).toBe(6);

    // Прямой вызов planSecondHalf сохраняет ту же структуру 6 атак + доп. атака ≤ 2 строк
    const rebuilt = planSecondHalf(cur.lesson, dictionary, keymap, 123, cur.stats);
    expect(rebuilt.filter((a) => a.phase === 'half2')).toHaveLength(6);
    expect(rebuilt.find((a) => a.phase === 'extra')?.rows.length).toBeLessThanOrEqual(2);
  });

  it('К4: матчи Кубка сохраняют фиксированный турнирный cupRecipe и турнирные пороги g/c даже при включённом shortAttacks', () => {
    // Ловит: порчу турнирного баланса Кубка настройкой `shortAttacks` обычных уроков.
    const cupTarget = cupLesson(9, yard, formDef.empty())!;
    expect(cupTarget.id).toBe('ru.yard.cup-9');
    const savedShort: MatchSettings = { goalMax: 1, concedeMin: 4, custom: false, preset: 'classic', volumePreset: 'shortAttacks' };
    const rules = presetRules(cupTarget, savedShort);
    expect(rules.goalMax).toBe(cupTarget.g);
    expect(rules.concedeMin).toBe(cupTarget.c);
    expect(rules.volumePreset).toBe('shortAttacks');
    const plan = planLesson(cupTarget, dictionary, keymap, 5);
    expect(plan.filter((a) => a.phase === 'half1')).toHaveLength(3);
  });

  it('К4: comebackLesson (soften уменьшает lesson.rows) с shortAttacks и compact согласован с lessonVolumeBase', () => {
    // Ловит: расхождение высоты строки между lessonVolumeBase и recipeHalf/reshapeHalfRows после смягчения урока.
    const cb4 = comebackLesson(yard, lessonByNo(4)); // lesson.rows = 1 (от Урока 3), но рецепт half1 = [3, 3, 3]
    expect(cb4.rows).toBe(1);
    const shortVol: LessonVolume = { preset: 'shortAttacks', maxAttackRows: null, volumePct: 100 };
    const compactVol: LessonVolume = { preset: 'compact', maxAttackRows: null, volumePct: 70 };
    const base = lessonVolumeBase(cb4);
    expect(base.rows).toBe(3);

    const shortLay = volumeLayout(base, shortVol);
    const compactLay = volumeLayout(base, compactVol);
    expect(shortLay.halfShape).toEqual([2, 2, 2, 2, 1]);
    expect(compactLay.halfShape).toEqual([2, 2, 2]);

    const raw = recipeHalf(cb4, 17, keymap, undefined, false)!;
    expect(recipeHalf({ ...cb4, volume: shortVol }, 17, keymap, undefined, false)!.map((r) => r.length)).toEqual(shortLay.halfShape);
    expect(recipeHalf({ ...cb4, volume: compactVol }, 17, keymap, undefined, false)!.map((r) => r.length)).toEqual(compactLay.halfShape);
    expect(reshapeHalfRows(raw, cb4.rows, shortVol).map((r) => r.length)).toEqual(shortLay.halfShape);
    expect(reshapeHalfRows(raw, cb4.rows, compactVol).map((r) => r.length)).toEqual(compactLay.halfShape);

    const runShort = prepareLessonRun(cb4, 17, {
      match: { data: { goalMax: 0, concedeMin: 3, custom: false, preset: 'classic', volumePreset: 'shortAttacks' } satisfies MatchSettings },
    }, true);
    const runCompact = prepareLessonRun(cb4, 17, {
      match: { data: { goalMax: 0, concedeMin: 3, custom: false, preset: 'classic', volumePreset: 'compact' } satisfies MatchSettings },
    }, true);
    if (runShort.state.phase === 'idle' || runCompact.state.phase === 'idle') throw new Error('expected running match');
    expect(runShort.state.plan.filter((a) => a.phase === 'half1').map((a) => a.rows.length)).toEqual(shortLay.halfShape);
    expect(runCompact.state.plan.filter((a) => a.phase === 'half1').map((a) => a.rows.length)).toEqual(compactLay.halfShape);
  });
});

describe('К5 (078 Т2, P0-4): пороги g/c, потолок ★★★ (starCeilingForVolume) и карточка вступления MatchWindows', () => {
  it('К5: классическая шкала g/c и пересчёт presetRules при активной нарезке (classic, soft, strict, custom)', () => {
    // Ловит: расхождение порогов атаки после дробления или занижение потолка ★★★ от длины одной короткой атаки.
    expect([1, 2, 3, 4, 5, 6].map(classicAttackThresholds)).toEqual([
      { g: 0, c: 3 },
      { g: 1, c: 4 },
      { g: 1, c: 5 },
      { g: 2, c: 5 },
      { g: 2, c: 6 },
      { g: 2, c: 6 },
    ]);

    const l9 = lessonByNo(9); // rows=4, g=2, c=5, total=24
    const l1 = lessonByNo(1); // rows=1, g=0, c=3, total=6

    // Урок 9 в shortAttacks → атаки по 2 строки → classic 1/4, soft 2/5, strict 0/3; но totalRows=24 → ★★★ до 5 ош.!
    expect(presetRules(l9, { preset: 'classic', custom: false, volumePreset: 'shortAttacks' })).toMatchObject({ goalMax: 1, concedeMin: 4 });
    expect(presetRules(l9, { preset: 'soft', custom: false, volumePreset: 'shortAttacks' })).toMatchObject({ goalMax: 2, concedeMin: 5 });
    expect(presetRules(l9, { preset: 'strict', custom: false, volumePreset: 'shortAttacks' })).toMatchObject({ goalMax: 0, concedeMin: 3 });
    expect(presetRules(l9, { goalMax: 3, concedeMin: 6, custom: true, preset: 'custom', volumePreset: 'shortAttacks' })).toMatchObject({ goalMax: 3, concedeMin: 6, custom: true });

    const lay9 = volumeLayout({ attacks: 3, rows: 4 }, volumeOf({ volumePreset: 'shortAttacks' }));
    expect(lay9.totalRows).toBe(24);
    expect(starCeilingForVolume(lay9.totalRows, 'classic')).toBe(5);
    expect(starCeilingForVolume(lay9.totalRows, 'strict')).toBe(2);
    expect(starCeilingForVolume(lay9.totalRows, 'soft')).toBeNull();
    expect(starRulesOf(4, 'classic', lay9.totalRows).maxErrors).toBe(5);

    // Урок 1 в shortAttacks (4+4=8 строк): g/c = 0/3, equiv = round(8/6) = 1 → ★★★ до 2 ош. (честный потолок Урока 1!)
    expect(presetRules(l1, { preset: 'classic', custom: false, volumePreset: 'shortAttacks' })).toMatchObject({ goalMax: 0, concedeMin: 3 });
    const lay1 = volumeLayout({ attacks: 3, rows: 1 }, volumeOf({ volumePreset: 'shortAttacks' }));
    expect(lay1.totalRows).toBe(8);
    expect(starCeilingForVolume(lay1.totalRows, 'classic')).toBe(2);

    // compact (70 %, 16 строк на Уроке 9) → equiv = round(16/6) = 3 → ★★★ до 4 ош.
    const lay9Compact = volumeLayout({ attacks: 3, rows: 4 }, volumeOf({ volumePreset: 'compact' }));
    expect(lay9Compact.totalRows).toBe(16);
    expect(starCeilingForVolume(lay9Compact.totalRows, 'classic')).toBe(4);
  });

  it('К5: starGoalText и MatchWindows.vue берут цель ★★★ из state.rules.maxErrors, а не из длины одной нарезанной атаки', () => {
    // Ловит: показ «★★★ — до 3 ош.» вместо «★★★ — до 5 ош.» во вступлении при нарезке 4-строчного урока на 2-строчные атаки.
    expect(starGoalText(2, 'classic', 5)).toBe('★★★ — до 5 ош.');
    expect(starGoalText(2, 'strict', 2)).toBe('★★★ — до 2 ош.');
    expect(starGoalText(2, 'soft', null)).toBe('★★★ — от 97,5 %');
    const src = readFileSync(new URL('../../src/screens/match/MatchWindows.vue', import.meta.url), 'utf8');
    expect(src).toContain('props.state.rules.maxErrors');
  });

  it('К5: prepareLessonRun передаёт totalRows в starRulesOf (compact, intensive, shortAttacks на Уроке 1)', () => {
    // Ловит: пропуск totalRows в starRulesOf (выживший мутант в src/app/match/run.ts:75).
    const compact9 = prepareLessonRun(lessonByNo(9), 11, {
      match: { data: { goalMax: 2, concedeMin: 5, custom: false, preset: 'classic', volumePreset: 'compact' } satisfies MatchSettings },
    });
    expect(compact9.state.phase).not.toBe('idle');
    if (compact9.state.phase === 'idle') throw new Error('expected running match');
    expect(compact9.state.rules.maxErrors).toBe(4);
    expect(compact9.state.rules.goalMax).toBe(1);
    expect(compact9.state.rules.concedeMin).toBe(5);

    const intensive4 = prepareLessonRun(lessonByNo(4), 11, {
      match: { data: { goalMax: 1, concedeMin: 5, custom: false, preset: 'classic', volumePreset: 'intensive' } satisfies MatchSettings },
    });
    if (intensive4.state.phase === 'idle') throw new Error('expected running match');
    expect(intensive4.state.rules.maxErrors).toBe(6);

    const short1 = prepareLessonRun(lessonByNo(1), 11, {
      match: { data: { goalMax: 0, concedeMin: 3, custom: false, preset: 'classic', volumePreset: 'shortAttacks' } satisfies MatchSettings },
    });
    if (short1.state.phase === 'idle') throw new Error('expected running match');
    expect(short1.state.rules.maxErrors).toBe(2);
  });
});

describe('К6 (078 Т2): сохранение полей объёма в мутаторах rules.ts / parent/view.ts и валидация matchDef', () => {
  it('К6: смена строгости (presetStep / stepRule / methodStep / customSettings / methodSettings) НЕ сбрасывает поля объёма', () => {
    // Ловит: потерю `volumePreset` / `maxAttackRows` / `volumePct` при клике по пресету строгости или счётчику `goalMax / concedeMin`.
    const lesson = { g: 2, c: 5, rows: 4, attacks: 3 };
    const start: MatchSettings = {
      goalMax: 1,
      concedeMin: 4,
      custom: false,
      preset: 'classic',
      volumePreset: 'custom',
      maxAttackRows: 2,
      volumePct: 130,
    };

    const soft = presetStep(start, 'soft', lesson)!;
    expect(soft).toMatchObject({ preset: 'soft', volumePreset: 'custom', maxAttackRows: 2, volumePct: 130 });

    const strict = presetStep(soft, 'strict', lesson)!;
    expect(strict).toMatchObject({ preset: 'strict', volumePreset: 'custom', maxAttackRows: 2, volumePct: 130 });

    const custom = presetStep(strict, 'custom', lesson)!;
    expect(custom).toMatchObject({ preset: 'custom', custom: true, volumePreset: 'custom', maxAttackRows: 2, volumePct: 130 });

    const stepped = stepRule(custom, 'goalMax', 1);
    expect(stepped).toMatchObject({ custom: true, volumePreset: 'custom', maxAttackRows: 2, volumePct: 130 });

    const directCustom = customSettings(start, { concedeMin: 6 });
    expect(directCustom).toMatchObject({ volumePreset: 'custom', maxAttackRows: 2, volumePct: 130 });

    const backMethod = methodStep(stepped, lesson)!;
    expect(backMethod).toMatchObject({ custom: false, volumePreset: 'custom', maxAttackRows: 2, volumePct: 130 });

    const directMethod = methodSettings(lesson, start);
    expect(directMethod).toMatchObject({ volumePreset: 'custom', maxAttackRows: 2, volumePct: 130 });
  });

  it('К6: мутаторы объёма (volumePresetStep / stepAttackRows / stepVolumePct) сохраняют строгость и уважают границы', () => {
    // Ловит: сброс строгости при выборе объёма, отсутствие холостого null или выход счётчиков за 1..5 и 70..160 %.
    expect(VOLUME_PRESETS).toEqual(['method', 'shortAttacks', 'compact', 'intensive', 'custom']);
    expect(VOLUME_PCTS).toEqual([70, 100, 130, 160]);

    const lesson = { g: 2, c: 5, rows: 4, attacks: 3 };
    const softBase: MatchSettings = { goalMax: 3, concedeMin: 6, custom: false, preset: 'soft' };

    const short = volumePresetStep(softBase, 'shortAttacks', lesson)!;
    expect(short).toEqual({ goalMax: 2, concedeMin: 5, custom: false, preset: 'soft', volumePreset: 'shortAttacks' });
    expect(volumePresetStep(short, 'shortAttacks', lesson)).toBeNull(); // холостой повтор

    // Переход в custom наследует 2 строки и 100 %
    const customVol = volumePresetStep(short, 'custom', lesson)!;
    expect(customVol).toMatchObject({ preset: 'soft', volumePreset: 'custom', maxAttackRows: 2, volumePct: 100 });

    // Границы счётчика строк 1..5
    const down1 = stepAttackRows(customVol, -1, lesson)!;
    expect(down1.maxAttackRows).toBe(1);
    expect(canStepAttackRows(down1, -1, lesson)).toBe(false);
    expect(stepAttackRows(down1, -1, lesson)).toBeNull();

    // Границы счётчика объёма 70 / 100 / 130 / 160 %
    const pct70 = stepVolumePct(down1, -1, lesson)!;
    expect(pct70.volumePct).toBe(70);
    expect(canStepVolumePct(pct70, -1)).toBe(false);
    expect(stepVolumePct(pct70, -1, lesson)).toBeNull();

    const pct100 = stepVolumePct(pct70, 1, lesson)!;
    const pct130 = stepVolumePct(pct100, 1, lesson)!;
    const pct160 = stepVolumePct(pct130, 1, lesson)!;
    expect(pct160.volumePct).toBe(160);
    expect(canStepVolumePct(pct160, 1)).toBe(false);
    expect(stepVolumePct(pct160, 1, lesson)).toBeNull();

    // Ручные пороги строгости (`preset: 'custom'`) при смене объёма НЕ перезаписываются
    const manualStrict: MatchSettings = { goalMax: 2, concedeMin: 7, custom: true, preset: 'custom' };
    const manualShort = volumePresetStep(manualStrict, 'shortAttacks', lesson)!;
    expect(manualShort).toEqual({ goalMax: 2, concedeMin: 7, custom: true, preset: 'custom', volumePreset: 'shortAttacks' });

    // Возврат в 'method' снимает переопределение объёма; повторный клик по 'method' — холостой null
    const backMethod = volumePresetStep(short, 'method', lesson)!;
    expect(backMethod).toEqual({ goalMax: 3, concedeMin: 6, custom: false, preset: 'soft' });
    expect(volumePresetStep(backMethod, 'method', lesson)).toBeNull();
    expect(volumePresetStep(emptyMatch(), 'method', lesson)).toBeNull();
  });

  it('К6: matchDef.check принимает новые опциональные поля и отвергает порчу', () => {
    // Ловит: невалидные значения volumePreset / maxAttackRows / volumePct в сохранении или поломку старых профилей.
    expect(matchDef.check(emptyMatch())).toEqual([]);
    expect(matchDef.check({ goalMax: 1, concedeMin: 4, custom: false, preset: 'classic', volumePreset: 'shortAttacks' })).toEqual([]);
    expect(matchDef.check({ goalMax: 1, concedeMin: 4, custom: false, volumePreset: 'custom', maxAttackRows: 3, volumePct: 130 })).toEqual([]);
    expect(matchDef.check({ goalMax: 1, concedeMin: 4, custom: false, volumePreset: 'method', maxAttackRows: null, volumePct: 100 })).toEqual([]);
    expect(matchDef.check({ goalMax: 1, concedeMin: 4, custom: false, volumePreset: 'turbo' })).toEqual(['volumePreset']);
    expect(matchDef.check({ goalMax: 1, concedeMin: 4, custom: false, maxAttackRows: 0 })).toEqual(['maxAttackRows']);
    expect(matchDef.check({ goalMax: 1, concedeMin: 4, custom: false, maxAttackRows: 6 })).toEqual(['maxAttackRows']);
    expect(matchDef.check({ goalMax: 1, concedeMin: 4, custom: false, maxAttackRows: 2.5 })).toEqual(['maxAttackRows']);
    expect(matchDef.check({ goalMax: 1, concedeMin: 4, custom: false, volumePct: 85 })).toEqual(['volumePct']);
  });
});
