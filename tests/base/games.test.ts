/** К5 (067 Т6): правила Чеканки, Мемори формы, Вратаря (036-Р6, Р14, Р15; 067 design §8). Часы и семя — снаружи. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import cfg from '../../src/content/base.json';
import { fallMs, scoreKeepy, startKeepy, stepKeepy } from '../../src/engine/base/games/keepy';
import { scoreKeeper, sectors, startKeeper, stepKeeper, type KeeperState } from '../../src/engine/base/games/keeper';
import { finishFun } from '../../src/engine/base/finish';
import { scoreFree, startFree, stepFree, timeFree, wordsFor, type FreeState } from '../../src/engine/base/games/free';
import { TACTIC_IDS, atGoal, beginMini, blockedTargets, foeStepLimit, foeStepsOf, forward, guardKey, holdLimit, openTactics, openTargets, scoreMini, shooter, shotChance, startMini, stepMini, type MiniState } from '../../src/engine/base/games/mini';
import { createRandom, randomInt } from '../../src/engine/random';
import dict from '../../src/content/dictionary.json';
import { baseDef } from '../../src/engine/base/section';
import { ru } from '../../src/i18n/ru';
import { freeMissReasons, freeMissText } from '../../src/app/base/free';
import { keepyStartKeys } from '../../src/app/base/keepy';
import { canBegin } from '../../src/app/base/play';
import { MEMO_CLUB, scoreMemo, startMemo, stepMemo, type MemoState } from '../../src/engine/base/games/memo';

const key = (k: string) => ({ kind: 'key' as const, key: k });
const tick = { kind: 'tick' as const };

describe('К5 · Чеканка', () => {
  const s0 = startKeepy({ keys: ['а', 'о'] }, 7);

  it('Ловит: верная буква в зоне удара — +1, мяч берёт следующую букву только из выученных', () => {
    const t = fallMs(0) - 100;
    const s = stepKeepy(s0, key(s0.letter as string), t);
    expect(scoreKeepy(s)).toBe(1);
    expect(['а', 'о']).toContain(s.letter);
    expect(s.since).toBe(t);
  });

  it('Ловит: слишком ранняя верная клавиша игнорируется без штрафа', () => {
    const s = stepKeepy(s0, key(s0.letter as string), 10);
    expect(s).toBe(s0);
  });

  it('Ловит: два промаха игру не кончают, третий кончает (036-Р6, «Промахи можно ещё 2»); после конца ввод не меняет', () => {
    expect(cfg.keepy.lives).toBe(3);
    const wrong = (s: typeof s0) => (s.letter === 'а' ? 'о' : 'а');
    let a = stepKeepy(s0, key(wrong(s0)), 500);
    expect(a.over).toBe(false);
    a = stepKeepy(a, key(wrong(a)), 600);
    expect(a.over).toBe(false);
    expect(a.misses).toBe(2);
    a = stepKeepy(a, key(wrong(a)), 700);
    expect(a.over).toBe(true);
    expect(a.misses).toBe(cfg.keepy.lives);
    let b = s0;
    for (let i = 0; i < 3; i++) b = stepKeepy(b, tick, b.since + fallMs(0) + 1);
    expect(b.over).toBe(true);
    expect(stepKeepy(b, key('а'), 9999)).toBe(b);
    expect(stepKeepy(s0, tick, 100)).toBe(s0);
  });

  it('Ловит: верная клавиша после того, как мяч упал (тика не было), — промах, не касание (К5)', () => {
    const s = stepKeepy(s0, key(s0.letter as string), fallMs(0) + 50);
    expect(scoreKeepy(s)).toBe(0);
    expect(s.misses).toBe(1);
  });

  it('Ловит: мяч ускоряется, но не быстрее предела; без выученных клавиш игра сразу кончена; то же семя — то же поле', () => {
    expect(fallMs(10)).toBeLessThan(fallMs(0));
    expect(fallMs(10_000)).toBe(cfg.keepy.minFallMs);
    expect(startKeepy({ keys: [] }, 1).over).toBe(true);
    expect(startKeepy({ keys: ['а', 'о', 'л'] }, 5)).toEqual(startKeepy({ keys: ['а', 'о', 'л'] }, 5));
  });

  it('Г.18 старт Чеканки: показаны четыре клавиши принятого кадра, а пул игры не урезан', () => {
    const keys = ['в', 'а', 'о', 'л', 'ы', 'д'];
    expect(keepyStartKeys(keys)).toEqual(['в', 'а', 'о', 'л']);
    expect(keys).toHaveLength(6);
  });

  it('Ловит: первый старт Чеканки получает курс А О В Л Ы Д, а показывает общий ряд В А О Л (Э4.27)', () => {
    const keys = ['а', 'о', 'в', 'л', 'ы', 'д'];
    expect(keepyStartKeys(keys)).toEqual(['в', 'а', 'о', 'л']);
    expect(keys).toEqual(['а', 'о', 'в', 'л', 'ы', 'д']);
  });
});

describe('К5 · Мемори формы', () => {
  const kits = ['club', 'k1', 'k2', 'k3'];
  const keys = ['а', 'о', 'л', 'д', 'ж', 'ф', 'ы', 'в'];
  const keys10 = [...keys, 'п', 'р'];
  const keys16 = [...keys10, 'к', 'е', 'н', 'г', 'ш', 'т'];

  it('К1 (077-Р1) Ловит: нет цифр, число пар = min(maxPairs, форм, floor(букв / 2)); у каждой карты своя буква из выученных', () => {
    const s = startMemo({ keys, kits }, 3);
    expect(s.cards).toHaveLength(8);
    expect(new Set(s.cards.map((c) => c.key)).size).toBe(8);
    expect(s.cards.every((c) => keys.includes(c.key))).toBe(true);
    for (const k of kits) expect(s.cards.filter((c) => c.kit === k)).toHaveLength(2);

    const manyKits = [MEMO_CLUB, ...Array.from({ length: 11 }, (_, i) => `k${i + 1}`)];
    const yard = startMemo({ keys: keys10, kits: manyKits }, 3);
    expect(yard.cards).toHaveLength(10); // 5 пар во Дворе, без цифр
    expect(yard.cards.every((c) => keys10.includes(c.key) && !/\d/.test(c.key))).toBe(true);

    const limited = startMemo({ keys, kits: manyKits }, 3);
    expect(limited.cards).toHaveLength(8); // 8 букв → 4 пары, не 16 с цифрами
    expect(limited.cards.every((c) => keys.includes(c.key))).toBe(true);

    const region = startMemo({ keys: keys16, kits: manyKits }, 3);
    expect(region.cards).toHaveLength(16); // потолок 8 пар в Районе
    expect(region.cards.every((c) => keys16.includes(c.key))).toBe(true);
  });

  it('К1 (077-Р1) Ловит: форма клуба (MEMO_CLUB) всегда в раскладе, а при > 8 формах участвует вся коллекция (вкл. 9-ю+)', () => {
    const manyKits = [MEMO_CLUB, ...Array.from({ length: 11 }, (_, i) => `k${i + 1}`)];
    const seen = new Set<string>();
    for (let seed = 0; seed < 25; seed++) {
      const s = startMemo({ keys: keys16, kits: manyKits }, seed);
      expect(s.cards.filter((c) => c.kit === MEMO_CLUB)).toHaveLength(2);
      for (const c of s.cards) seen.add(c.kit);
    }
    expect(seen.has('k9') || seen.has('k10') || seen.has('k11')).toBe(true);
    // даже если форма клуба передана не первой — она всё равно закреплена в раскладе
    const clubLate = startMemo({ keys: keys10, kits: ['k1', 'k2', 'k3', 'k4', 'k5', 'k6', MEMO_CLUB] }, 7);
    expect(clubLate.cards.filter((c) => c.kit === MEMO_CLUB)).toHaveLength(2);
  });

  it('К1 (077-Р1) Ловит: при < 2 пар игра не стартует с done: true и не записывает вечный рекорд 0', () => {
    for (const bad of [
      startMemo({ keys: [], kits }, 1),
      startMemo({ keys: ['а', 'о'], kits }, 1),
      startMemo({ keys: ['а', 'о', 'л'], kits }, 1),
      startMemo({ keys, kits: [MEMO_CLUB] }, 1),
    ]) {
      expect(bad.cards).toEqual([]);
      expect(bad.done).toBe(false);
      expect(stepMemo(bad, key('а'), 100).done).toBe(false);
      expect(stepMemo(bad, tick, 5000).done).toBe(false);
    }
    const memoSrc = readFileSync(new URL('../../src/screens/memo/Memo.vue', import.meta.url), 'utf8');
    expect(memoSrc).toMatch(/\.mc\s*\{[^}]*min-width:\s*0;[^}]*overflow:\s*hidden;/);
    expect(memoSrc).toMatch(/\.mini\s*\{[^}]*display:\s*grid;[^}]*grid-template-columns:\s*1fr 1fr;[^}]*width:\s*100%;[^}]*margin-left:\s*0;/);
  });

  it('К13 К1 (077 Т6): при < 2 пар Memo.vue блокирует старт и Enter, а FunStart показывает причину needMore', () => {
    // Ловит: переход в phase === 'play' по Enter или кнопке «Играть» при пустой раздаче Мемори (< 2 пар).
    expect(canBegin({ phase: 'start', repeat: false, onButton: false, openedAt: 0, now: 500, delay: 300, allowed: false })).toBe(false);
    expect(canBegin({ phase: 'start', repeat: false, onButton: false, openedAt: 0, now: 500, delay: 300 })).toBe(true);
    expect(ru.base.memo.needMore).toBeTypeOf('string');
    const memoSrc = readFileSync(new URL('../../src/screens/memo/Memo.vue', import.meta.url), 'utf8');
    const startSrc = readFileSync(new URL('../../src/screens/fun/FunStart.vue', import.meta.url), 'utf8');
    const runSrc = readFileSync(new URL('../../src/screens/fun/useFunRun.ts', import.meta.url), 'utf8');
    expect(memoSrc).toContain('canStart:');
    expect(memoSrc).toContain(':blocked=');
    expect(startSrc).toContain('blocked?:');
    expect(runSrc).toContain('canStart?:');
  });

  const pairOf = (s: MemoState, same: boolean): [string, string] => {
    const a = s.cards[0];
    const b = s.cards.find((c, i) => i > 0 && (c.kit === a?.kit) === same);
    return [a?.key as string, b?.key as string];
  };

  it('Ловит: пара — ход; одинаковые остаются, разные закрываются по времени или со следующим нажатием', () => {
    let s = startMemo({ keys, kits }, 3);
    const [a, b] = pairOf(s, false);
    s = stepMemo(stepMemo(s, key(a), 0), key(b), 100);
    expect(scoreMemo(s)).toBe(1);
    expect(s.up).toHaveLength(2);
    expect(stepMemo(s, tick, 100 + cfg.memo.hideMs - 1).up).toHaveLength(2);
    expect(stepMemo(s, tick, 100 + cfg.memo.hideMs).up).toHaveLength(0);
    const [c, d] = pairOf(s, true);
    const t = stepMemo(stepMemo(stepMemo(s, tick, 5000), key(c), 5000), key(d), 5100);
    expect(t.cards.filter((x) => x.face === 'done')).toHaveLength(2);
    expect(scoreMemo(t)).toBe(2);
    const fresh = s.cards.find((x) => x.face === 'down')?.key as string;
    expect(stepMemo(s, key(fresh), 200).up).toHaveLength(1);
  });

  it('Ловит: повторное нажатие на открытую карту и чужая клавиша — не ход; все пары — игра окончена', () => {
    let s = startMemo({ keys, kits }, 3);
    const first = s.cards[0]?.key as string;
    s = stepMemo(s, key(first), 0);
    expect(stepMemo(s, key(first), 1)).toBe(s);
    expect(stepMemo(s, key('я'), 1)).toBe(s);
    let g = startMemo({ keys, kits }, 4);
    for (const k of kits) {
      const ks = g.cards.filter((c) => c.kit === k).map((c) => c.key);
      g = stepMemo(stepMemo(g, key(ks[0] as string), 0), key(ks[1] as string), 1);
    }
    expect(g.done).toBe(true);
    expect(scoreMemo(g)).toBe(4);
    expect(stepMemo(g, key('а'), 2)).toBe(g);
  });
});

describe('К5 · Вратарь ФЫВА ОЛДЖ', () => {
  const row = ['ф', 'ы', 'в', 'а', 'о', 'л', 'д', 'ж'];

  it('Ловит: невыученная клавиша — сектор закрыт, мяч туда не летит (036-Р15)', () => {
    expect(sectors(['ф', 'ы', 'я']).filter((x) => x.open).map((x) => x.key)).toEqual(['ф', 'ы']);
    for (let seed = 0; seed < 30; seed++) {
      let s = startKeeper({ keys: ['а', 'о', 'я'] }, seed);
      for (let i = 0; i < cfg.keeper.shots; i++) {
        expect(['а', 'о']).toContain(s.cur);
        s = stepKeeper(s, tick, s.since + cfg.keeper.windowMs + 1);
      }
      expect(s.over).toBe(true);
    }
  });

  it('Ловит: сейв за окно времени; пропуск и неверная клавиша — без штрафа; серия — 20 ударов', () => {
    let s: KeeperState = startKeeper({ keys: row }, 2);
    s = stepKeeper(s, key(s.cur as string), 500);
    expect(scoreKeeper(s)).toBe(1);
    const wrong = row.find((k) => k !== s.cur) as string;
    expect(stepKeeper(s, key(wrong), 600)).toBe(s);
    const passed = stepKeeper(s, tick, s.since + cfg.keeper.windowMs + 1);
    expect(scoreKeeper(passed)).toBe(1);
    expect(passed.shot).toBe(s.shot + 1);
    let t = startKeeper({ keys: row }, 2);
    let now = 0;
    for (let i = 0; i < cfg.keeper.shots; i++) {
      now += 100;
      t = stepKeeper(t, key(t.cur as string), now);
    }
    expect(t.over).toBe(true);
    expect(scoreKeeper(t)).toBe(cfg.keeper.shots);
    expect(stepKeeper(t, key('а'), now + 1)).toBe(t);
  });

  it('Ловит: поздняя верная клавиша — пропуск; без клавиш ряда серия окончена сразу', () => {
    const s = startKeeper({ keys: row }, 2);
    const late = stepKeeper(s, key(s.cur as string), cfg.keeper.windowMs + 1);
    expect(scoreKeeper(late)).toBe(0);
    expect(late.shot).toBe(2);
    expect(startKeeper({ keys: ['я'] }, 1).over).toBe(true);
  });
});

describe('К5 · Мини-футбол', () => {
  const keys = ['а', 'о', 'в', 'л', 'ы', 'д'];
  const ctx = (cur: number, streak = 0, rank = 0, tactic: string | null = null) => ({ keys, cur, streak, tactic, ranks: Object.fromEntries(keys.map((k) => [k, rank])) });
  /** Верная клавиша двустороннего футзала: в обороне — буква защитника `guardKey`, у ворот — Пробел, в атаке — открытый партнёр `openTargets[0]`. */
  const right = (s: MiniState): string => {
    if (s.foe != null) return guardKey(s) ?? ' ';
    if (atGoal(s)) return ' ';
    const open = openTargets(s)[0];
    return open !== undefined ? (s.team[open] as string) : ' ';
  };

  it('Ловит: размер команды по вехам урока — 6 → 2, 7 → 3, 10 → 3, 11 → 4; буквы только выученные', () => {
    expect(startMini(ctx(3), 1).team).toHaveLength(2);
    expect(startMini(ctx(6), 1).team).toHaveLength(2);
    expect(startMini(ctx(7), 1).team).toHaveLength(3);
    expect(startMini(ctx(10), 1).team).toHaveLength(3);
    expect(startMini(ctx(11), 1).team).toHaveLength(4);
    for (const k of startMini(ctx(11), 5).team) expect(keys).toContain(k);
    expect(startMini({ keys: ['а'], cur: 11 }, 1).over).toBe(true);
  });

  it('К13 Моменты 19 и 25: буква партнёра — пас; чужая клавиша — отбор; своя буква и ранний Пробел — НЕ отбор', () => {
    const s = startMini(ctx(4), 3);
    const p = stepMini(s, key(s.team[1] as string), 100);
    expect(p.holder).toBe(1);
    expect(p.passes).toBe(1);
    const self = stepMini(s, key(s.team[0] as string), 100);
    expect(self.steals).toBe(0);
    expect(self.holder).toBe(s.holder);
    expect(self.passes).toBe(0);
    const foreign = stepMini(s, key('я'), 100);
    expect(foreign.steals).toBe(1);
    expect(foreign.passes).toBe(0);
    const early = stepMini(s, key(' '), 100);
    expect(early.steals).toBe(0);
    expect(early.holder).toBe(s.holder);
    expect(early.passes).toBe(0);
  });

  it('Ловит: в 3×3 и 4×4 прямой заброс на форварда перекрыт защитником; до ворот ведёт только пошаговый пас по открытым линиям', () => {
    const s3 = startMini(ctx(7), 3);
    expect(shooter(s3)).toBeNull();
    expect(openTargets(s3)).toEqual([1]);
    expect(blockedTargets(s3)).toEqual([2]);
    const intercepted = stepMini(s3, key(s3.team[2] as string), 100);
    expect(intercepted.steals).toBe(1);
    expect(intercepted.foe).not.toBeNull();
    const mid = stepMini(s3, key(s3.team[1] as string), 100);
    expect(mid.holder).toBe(1);
    expect(atGoal(mid)).toBe(false);
    expect(openTargets(mid)).toEqual([2]);
    const ready = stepMini(mid, key(mid.team[2] as string), 200);
    expect(ready.holder).toBe(2);
    expect(shooter(ready)).toBe(2);
    expect(atGoal(ready)).toBe(true);
  });

  it('Ловит: после потери мяч переходит сопернику; верная буква защитника перехватывает, промах/таймаут приближает удар по нашим воротам', () => {
    let s = startMini(ctx(7), 3);
    s = stepMini(s, key(s.team[1] as string), 100);
    const lost = stepMini(s, key('я'), 200);
    expect(lost.foe).not.toBeNull();
    expect(lost.foe?.stepsLeft).toBe(cfg.mini.foeSteps);
    expect(lost.passes).toBe(0);
    const recovered = stepMini(lost, key(guardKey(lost) as string), 350);
    expect(recovered.foe).toBeNull();
    expect(recovered.recovers).toBe(1);
    expect(recovered.holder).toBe(0);
  });

  it('Ловит: удар нападающим — гол или сейв по надёжности; победа продолжает серию, ничья и поражение обнуляют', () => {
    let s = startMini(ctx(4, 2, 4), 3);
    let t = 100;
    while (s.us === 0 && t < 60000) {
      s = stepMini(s, key(right(s)), (t += 100));
    }
    expect(s.us).toBe(1);
    expect(s.passes).toBe(0);
    const end = stepMini(s, tick, cfg.mini.matchMs);
    expect(end.over).toBe(true);
    expect(scoreMini({ ...end, them: 0 })).toBe(3);
    expect(scoreMini({ ...end, us: 1, them: 1 })).toBe(0);
    expect(scoreMini({ ...end, us: 0, them: 1 })).toBe(0);
    expect(stepMini(end, key(' '), cfg.mini.matchMs + 1)).toBe(end);
  });

  it('Ловит: просрочка удержания отдаёт мяч сопернику; без перехвата соперник доходит до наших ворот и бьёт', () => {
    let s = startMini(ctx(4), 3);
    s = stepMini(s, tick, cfg.mini.holdMs + 1);
    expect(s.steals).toBe(1);
    expect(s.foe).not.toBeNull();
    const afterFoe = stepMini(s, tick, s.since + cfg.mini.foeSteps * foeStepLimit() + 50);
    expect(afterFoe.foe).toBeNull();
    expect(afterFoe.lastShot?.side).toBe('them');
  });

  it('Ловит: сила от ранга — при тех же нажатиях высокий ранг даёт не меньше голов, чем низкий, и держит мяч дольше', () => {
    const run = (rank: number): MiniState => {
      let s = startMini(ctx(4, 0, rank), 11);
      for (let t = 1000; t < cfg.mini.matchMs; t += 1500) s = stepMini(s, key(right(s)), t);
      return stepMini(s, tick, cfg.mini.matchMs);
    };
    const low = run(0);
    const high = run(4);
    expect(high.us).toBeGreaterThanOrEqual(low.us);
    expect(high.us - high.them).toBeGreaterThanOrEqual(low.us - low.them);
    expect(high.steals).toBeLessThanOrEqual(low.steals);
    expect(holdLimit(high, 0)).toBeGreaterThan(holdLimit(low, 0));
    expect(shotChance(high)).toBeGreaterThan(shotChance(low));
  });

  /** Ребёнок: клавиша раз в `pace` мс; ошибка с вероятностью `err` — мимо; `mash` — любая клавиша подряд. */
  const play = (seed: number, pace: number, err: number, mash = false, tactic: string | null = null, cur = 7): MiniState => {
    const rnd = createRandom(seed * 7 + 1);
    let s = startMini(ctx(cur, 0, 1, tactic), seed);
    for (let t = pace; !s.over; t += pace) {
      const any = [...keys, ' '][randomInt(rnd, keys.length + 1)] as string;
      const pressed = [right(s), 'я', any][Math.min(2, Number(rnd() < err) + 2 * Number(mash))] as string;
      s = stepMini(s, key(pressed), t);
    }
    return s;
  };
  const seeds = Array.from({ length: 30 }, (_, i) => i + 1);

  it('К13 Момент 19 Вариант А: динамический прессинг по отрыву счёта, внимательный ребёнок выигрывает ≥ 22/30 (счёт ≤ 12, живая оборона), спамер и колотящий — 0/30', () => {
    const even = startMini(ctx(7), 3);
    const ahead: MiniState = { ...even, us: 4, them: 0 };
    expect(holdLimit(ahead, 0)).toBeLessThan(holdLimit(even, 0));
    expect(foeStepLimit(ahead)).toBeLessThan(foeStepLimit(even));

    const games = seeds.map((x) => play(x, 1400, 0.06, false, null, 7));
    const diffs = games.map((s) => s.us - s.them);
    expect(diffs.filter((d) => d > 0).length).toBeGreaterThanOrEqual(22);
    expect(Math.max(...games.map((s) => s.us))).toBeLessThanOrEqual(12);
    expect(games.filter((s) => (s.recovers ?? 0) > 0).length).toBeGreaterThanOrEqual(20);
    const mash = seeds.map((x) => play(x, 300, 0, true, null, 7));
    expect(mash.filter((m) => m.us > m.them)).toHaveLength(0);
    const spamWins = seeds.filter((x) => {
      let s = startMini(ctx(7, 0, 1), x);
      const locked = s.team[2] as string;
      let toggle = false;
      for (let t = 500; !s.over; t += 500) {
        toggle = !toggle;
        s = stepMini(s, key(toggle ? locked : ' '), t);
      }
      return s.us > s.them;
    });
    expect(spamWins).toHaveLength(0);
  });

  it('К21 тактики Вариант А: Фланг — удар +12 %, Прессинг — 3 шага сопернику, Короткий пас — удержание +2 с, Контратака — после перехвата сразу удар', () => {
    const base = startMini(ctx(7), 3);
    const t = (id: string) => startMini(ctx(7, 0, 0, id), 3);
    const T = cfg.mini.tactics;
    expect(shotChance(t('wing'))).toBe(shotChance(base));
    expect(shotChance({ ...t('wing'), prepared: true })).toBeCloseTo(shotChance(base) + T.wing.shotBonus);
    expect(foeStepsOf(t('press'))).toBe(T.press.foeSteps);
    expect(foeStepsOf(base)).toBe(cfg.mini.foeSteps);
    expect(stepMini(t('press'), key('я'), 100).foe?.stepsLeft).toBe(3);
    expect(holdLimit(t('short'), 0)).toBe(holdLimit(base, 0) + T.short.holdBonusMs);
    expect(shotChance(t('short'))).toBe(shotChance(base));
    const lost = stepMini(t('counter'), key('я'), 100);
    expect(lost.foe).not.toBeNull();
    const boom = stepMini(lost, key(guardKey(lost) as string), 300);
    expect([boom.foe, boom.holder, atGoal(boom)]).toEqual([null, forward(boom), true]);
  });

  it('Ловит: Фланг готовится пасом открытому краю, сохраняется до удара нападающего и сбрасывается после него — в 3×3 и 4×4', () => {
    for (const cur of [7, 11]) {
      const initial = startMini(ctx(cur, 0, 0, 'wing'), 4);
      expect(initial.prepared).toBe(false);
      const openIdx = openTargets(initial)[0]!;
      const wide = stepMini(initial, key(initial.team[openIdx] as string), 100);
      expect(wide.holder).toBe(openIdx);
      expect(wide.prepared).toBe(true);
      const ready = stepMini(wide, key(wide.team[forward(wide)] as string), 300);
      expect(atGoal(ready)).toBe(true);
      expect(ready.prepared).toBe(true);
      const shot = stepMini(ready, key(' '), 400);
      expect(shot.shots).toBe(1);
      expect(shot.prepared).toBe(false);
    }
  });

  it('Ловит: отбор по ошибке и по часам сбрасывает подготовку Фланга; обычная игра и другие тактики её не получают', () => {
    const start = startMini(ctx(7, 0, 0, 'wing'), 3);
    const ready = stepMini(start, key(start.team[1] as string), 100);
    expect(ready.prepared).toBe(true);
    expect(stepMini(ready, key('я'), 200).prepared).toBe(false);
    expect(stepMini(ready, tick, ready.since + holdLimit(ready, ready.holder) + 1).prepared).toBe(false);
    const plain = stepMini(startMini(ctx(7), 3), key(start.team[1] as string), 100);
    expect(plain.prepared).toBe(false);
    for (const tactic of ['press', 'short', 'counter']) {
      const other = startMini(ctx(7, 0, 0, tactic), 3);
      expect(stepMini(other, key(other.team[1] as string), 100).prepared).toBe(false);
    }
  });

  it('Ловит: детерминированная серия ударов — прежние +0,03 только у prepared; остальные исходы при том же зерне совпадают', () => {
    let improved = 0;
    for (let seed = 1; seed <= 500; seed++) {
      const initial = startMini(ctx(4, 0, 0, 'wing'), seed);
      const state = { ...initial, holder: forward(initial), passes: cfg.mini.minPasses };
      expect(shotChance(state)).toBe(cfg.mini.shotBase);
      expect(shotChance({ ...state, prepared: true })).toBeCloseTo(cfg.mini.shotBase + cfg.mini.tactics.wing.shotBonus);
      const plain = stepMini(state, key(' '), 100);
      const ready = stepMini({ ...state, prepared: true }, key(' '), 100);
      expect(ready.them).toBe(plain.them);
      expect(ready.steals).toBe(plain.steals);
      expect(ready.shots).toBe(plain.shots);
      expect(ready.prepared).toBe(false);
      expect(plain.prepared).toBe(false);
      expect(ready.us - plain.us).toBeGreaterThanOrEqual(0);
      expect(ready.us - plain.us).toBeLessThanOrEqual(1);
      improved += ready.us - plain.us;
    }
    expect(improved).toBeGreaterThan(0);
    expect(improved).toBeLessThan(500);
  });

  it('К21 без тактики или с неизвестной — игра прежняя; тактики открывают туры «Школы» 4, 8, 12, 16', () => {
    const base = startMini(ctx(4), 3);
    expect(base.tactic).toBeNull();
    expect(startMini(ctx(4, 0, 0, 'toString'), 3)).toEqual(base);
    expect(startMini(ctx(4, 0, 0, 'нет-такой'), 3)).toEqual(base);
    expect(startMini(ctx(4, 0, 0, 'wing'), 3).tactic).toBe('wing');
    expect([0, 3, 4, 7, 8, 11, 12, 15, 16, 40].map((n) => openTactics(n))).toEqual([[], [], ['wing'], ['wing'], ['wing', 'press'], ['wing', 'press'], ['wing', 'press', 'short'], ['wing', 'press', 'short'], [...TACTIC_IDS], [...TACTIC_IDS]]);
    expect(TACTIC_IDS).toEqual(['wing', 'press', 'short', 'counter']);
  });

  it('К21 честность: ни одна тактика не ломает баланс — средний ребёнок выигрывает с любой, а колотящий проигрывает 0/30', () => {
    const mean = (tc: string | null): number => seeds.reduce((a, x) => { const s = play(x, 1400, 0.06, false, tc, 7); return a + s.us - s.them; }, 0) / seeds.length;
    const plain = mean(null);
    expect(plain).toBeGreaterThanOrEqual(3);
    for (const id of TACTIC_IDS) {
      expect(mean(id)).toBeGreaterThanOrEqual(plain - 0.3);
      expect(seeds.map((x) => play(x, 300, 0, true, id, 7)).filter((m) => m.us > m.them)).toHaveLength(0);
    }
  });

  it('Ловит: старт ставит серию на кон — lastN.mini = 0 без траты лимита; итог: победа — прежняя + 1; брошенный матч — 0', () => {
    const base = { ...baseDef.empty(), lastN: { mini: { n: 2 } } };
    const b = beginMini({ base });
    expect(b.streak).toBe(2);
    expect(b.save.base.lastN.mini).toEqual({ n: 0 });
    expect(b.save.base.today).toBe(0);
    expect(baseDef.check(b.save.base)).toEqual([]);
    expect(beginMini(b.save).streak).toBe(0);
    expect(beginMini({ base: baseDef.empty() }).streak).toBe(0);
    const won3 = scoreMini({ ...startMini(ctx(4, b.streak), 3), us: 2, them: 1 });
    expect(won3).toBe(3);
    const r = finishFun(b.save, { id: 'mini', score: won3, run: 'm1' }, { day: '2026-11-19' });
    expect(r.save.base.lastN.mini?.n).toBe(3);
    expect(r.view).toMatchObject({ record: 'first', score: 3 });
    expect(baseDef.check(r.save.base)).toEqual([]);
  });

  it('Ловит: итог проходит finishFun и baseDef.check; тактика — только место (067-Р22)', () => {
    const s = startMini(ctx(4), 3);
    expect(s.tactic).toBeNull();
    const end = { ...stepMini(s, tick, cfg.mini.matchMs), us: 1, them: 0 };
    const r = finishFun({ base: baseDef.empty() }, { id: 'mini', score: scoreMini(end), run: 'm1' }, { day: '2026-11-19' });
    expect(r.view).toMatchObject({ record: 'first', score: 1 });
    expect(baseDef.check(r.save.base)).toEqual([]);
    expect(r.save.base.lastN.mini?.n).toBe(1);
  });
});

describe('К5 · Штрафной через стенку', () => {
  const keys = ['а', 'о', 'в', 'л'];
  const words = dict.ru.words;

  it('Г.18 старт Штрафного: лимит не выдаём заранее, лишних строк из принятого кадра нет (067-Р255, Р284)', () => {
    expect(ru.base.free.rules).toEqual(['Пять ударов — пять слов.', 'Слова только из твоих букв.', 'Рекорд — сколько голов из 5 и за какое время.']);
  });

  it('Ловит: слова-мишени — только из выученных букв, 5 ударов, при том же зерне те же', () => {
    for (let seed = 0; seed < 20; seed++) {
      const w = wordsFor(keys, seed, words);
      expect(w).toHaveLength(cfg.free.shots);
      for (const word of w) for (const c of word) expect(keys).toContain(c);
    }
    expect(wordsFor(keys, 4, words)).toEqual(wordsFor(keys, 4, words));
    expect(wordsFor([], 1, words)).toEqual([]);
    expect(startFree({ keys: [], words }, 1).over).toBe(true);
  });

  it('Ловит: длина мишеней — от minWordLen до maxWordLen; при ключах аовл однобуквенных мишеней нет; при одной букве мишени — сама буква', () => {
    for (let seed = 0; seed < 20; seed++) {
      for (const w of wordsFor(['а', 'о', 'в', 'л'], seed, words)) {
        expect(w.length).toBeGreaterThanOrEqual(cfg.free.minWordLen);
        expect(w.length).toBeLessThanOrEqual(cfg.free.maxWordLen);
      }
    }
    expect(wordsFor(['ж'], 1, words)).toEqual(['ж', 'ж', 'ж', 'ж', 'ж']);
    for (const w of wordsFor(['а', 'о', 'в', 'л'], 1, ['аааааааа', 'а'])) expect(['а', 'о', 'в', 'л']).toContain(w);
  });

  /** Серия ударов: 1 — набрать слово верно, 0 — первая буква неверная. */
  const play = (s0: FreeState, goals: number[]): FreeState => {
    let s = s0;
    let t = 0;
    for (const g of goals) {
      const word = s.words[s.shot] as string;
      for (const c of word) {
        t += 500;
        s = stepFree(s, key(g ? c : 'я'), t);
        if (!g) break;
      }
    }
    return s;
  };

  it('Ловит: верные буквы слова — гол; неверная буква — в стенку, без гола; пять ударов — конец', () => {
    const s = play(startFree({ keys, words }, 2), [1, 0, 1, 1, 0]);
    expect(s.over).toBe(true);
    expect(scoreFree(s)).toBe(3);
    expect(stepFree(s, key('а'), 99999)).toBe(s);
  });

  it('Ловит: слово не набрано за wordMs — удар без гола; тик слово не меняет', () => {
    const s = startFree({ keys, words }, 2);
    expect(stepFree(s, tick, 100)).toBe(s);
    const late = stepFree(s, tick, cfg.free.wordMs + 1);
    expect(late.shot).toBe(1);
    expect(late.goals).toBe(0);
  });

  it('Р286 причина каждого промаха: неверная буква хранит нужную, таймаут — время; последний удар тоже сохраняется', () => {
    let s = startFree({ keys, words }, 2);
    const expected = s.words[0]?.[0] as string;
    s = stepFree(s, key('я'), 100);
    expect(s.misses).toEqual([{ reason: 'letter', expected }]);
    expect(freeMissText(s.misses[0]!)).toBe(`Не та буква — нужна «${expected}»`);
    s = stepFree(s, tick, s.since + cfg.free.wordMs + 1);
    expect(s.misses[1]).toMatchObject({ reason: 'time' });
    expect(freeMissText(s.misses[1]!)).toBe('Не успел');
    expect(freeMissReasons([true, false, true, false], s.misses)).toEqual([undefined, 'letter', undefined, 'time']);
    while (!s.over) s = stepFree(s, key('я'), s.since + 100);
    expect(s.misses).toHaveLength(cfg.free.shots);
    expect(s.misses.at(-1)).toMatchObject({ reason: 'letter' });
  });

  it('Ловит: время серии — целые секунды; нечётное число шагов по 500 мс округляется вверх (5 шагов = 2,5 с → 3)', () => {
    const s = play(startFree({ keys, words }, 2), [0, 0, 0, 0, 0]);
    expect(s.endedAt).toBe(2500);
    expect(timeFree(s, 0)).toBe(3);
  });

  it('Ловит: итог «голов и время» проходит finishFun и baseDef.check; при равных голах меньшее время — рекорд', () => {
    const s = play(startFree({ keys, words }, 2), [1, 1, 0, 0, 0]);
    expect(Number.isInteger(timeFree(s, 0))).toBe(true);
    const first = finishFun({ base: baseDef.empty() }, { id: 'free', score: scoreFree(s), t: 47, run: 'f1' }, { day: '2026-11-19' });
    expect(first.view).toMatchObject({ record: 'first', score: 2 });
    expect(baseDef.check(first.save.base)).toEqual([]);
    expect(first.save.base.records.free).toMatchObject({ n: 2, t: 47 });
    const slow = finishFun(first.save, { id: 'free', score: 2, t: 59, run: 'f2' }, { day: '2026-11-19' });
    expect(slow.view).toMatchObject({ record: 'same' });
    const fast = finishFun(first.save, { id: 'free', score: 2, t: 40, run: 'f3' }, { day: '2026-11-19' });
    expect(fast.view).toMatchObject({ record: 'beaten' });
  });
});
