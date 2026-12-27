// Мини-футбол на экране (067 Т21): app/base/mini. Отдельный файл: finish.test.ts упёрся в 600 строк.
import { describe, expect, it } from 'vitest';
import cfg from '../../src/content/base.json';
import { clockAt, finishMini, freezeClock, freshClock, GOAL_PAUSE_MS, holdRatio, lineupOf, matchLeft, matchLength, miniChar, miniEvent, miniRanks, miniResult, pauseOf, scoreMini, startMatch, tacticFlash, tacticKey, tacticsOf } from '../../src/app/base/mini';
import { blockedTargets, guardKey, openTargets, shotChance, startMini, stepMini, teamSize, type MiniState } from '../../src/engine/base/games/mini';
import { baseDef, type Base } from '../../src/engine/base/section';
import { schoolDef, type Tour } from '../../src/engine/school/section';
import { at, layoutOf, LEFT_GK, RIGHT_GK, SPOTS, WING_SPOTS, ZONE } from '../../src/components/mini/miniGeo';

describe('Т21 · Мини-футбол на экране (app/base/mini)', () => {
  const state = (o: Partial<MiniState> = {}): MiniState => ({ ...startMini({ keys: ['а', 'о', 'л'], cur: 6 }, 3), ...o });
  const sectionsOf = (base: Base) => ({ base: { data: base } }) as unknown as Parameters<typeof miniRanks>[0];

  it('К21 miniChar: буква и Пробел — события матча; знаки, служебные и повтор — нет', () => {
    expect(miniChar({ code: 'KeyF' })).toBe('а');
    expect(miniChar({ code: 'Space' })).toBe(' ');
    expect(miniChar({ code: 'Digit1' })).toBeNull();
    expect(miniChar({ code: 'Enter' })).toBeNull();
    expect(miniChar({ code: 'Space', repeat: true })).toBeNull();
  });
  it('К21 miniRanks: ранг клавиши — ранг её пальца из формы; без формы — 0', () => {
    expect(miniRanks(undefined, ['а', 'о'])).toEqual({ а: 0, о: 0 });
    const form = { fingers: { lp: { w: '', max: 3, cand: { rank: 0, n: 0 } } } };
    expect(miniRanks({ form: { data: form } }, ['ф', 'о'])).toEqual({ ф: 3, о: 0 });
  });
  it('К21 startMatch (067-Р50): серия ставится на кон — lastN.mini = 0, прежняя серия возвращена, лимит дня цел', () => {
    const base: Base = { ...baseDef.empty(), lastN: { mini: { n: 4 } }, today: 1, day: '2026-11-19' };
    const saved: Base[] = [];
    const streak = startMatch(sectionsOf(base), (patch) => {
      saved.push(patch.base as Base);
      return { ok: true };
    });
    expect(streak).toBe(4);
    expect(saved).toHaveLength(1);
    expect(saved[0]?.lastN.mini).toEqual({ n: 0 });
    expect(saved[0]?.today).toBe(1);
  });
  it('К21 miniEvent: гол, гол соперника, отбор и сейв вратаря различаются; пас и холостой тик — ничего', () => {
    const s = state();
    expect(miniEvent(s, { ...s, us: 1 })).toBe('goal');
    expect(miniEvent(s, { ...s, them: 1, steals: 3 })).toBe('foeGoal');
    expect(miniEvent(s, { ...s, steals: 1 })).toBe('steal');
    expect(miniEvent(s, { ...s, shots: 1 })).toBe('saved');
    expect(miniEvent(s, { ...s, holder: 1, passes: 1 })).toBeNull();
  });
  it('Р285/Р289 вспышка тактики: Фланг, Прессинг, Короткий пас и Контратака вспыхивают на своих событиях Варианта А', () => {
    const press = state({ tactic: 'press', foe: null });
    expect(tacticFlash(press, { ...press, foe: { holder: 0, guard: 1, stepsLeft: 3, since: 100 } })).toBe('press');
    expect(tacticFlash(press, { ...press, foe: { holder: 0, guard: 1, stepsLeft: 2, since: 100 } })).toBeNull();
    const short = state({ tactic: 'short', passes: 0, since: 0 });
    expect(tacticFlash(short, { ...short, passes: 1, since: cfg.mini.holdMs + 100 })).toBe('short');
    const counter = state({ tactic: 'counter', foe: { holder: 0, guard: 1, stepsLeft: 2, since: 100 }, recovers: 0 });
    expect(tacticFlash(counter, { ...counter, foe: null, recovers: 1, holder: 1, passes: 1 })).toBe('counter');
    const wing = state({ tactic: 'wing', prepared: false });
    expect(tacticFlash(wing, { ...wing, prepared: true })).toBe('wing');
    expect(tacticFlash(wing, { ...wing, us: 1 })).toBeNull();
    expect(tacticFlash({ ...wing, prepared: true }, { ...wing, prepared: true, holder: 1 })).toBeNull();
  });
  it('К21 pauseOf (067-Р52): часы стоят только на гол — наш или соперника', () => {
    expect(pauseOf('goal')).toBe(GOAL_PAUSE_MS);
    expect(pauseOf('foeGoal')).toBe(GOAL_PAUSE_MS);
    expect(pauseOf('steal')).toBe(0);
    expect(pauseOf(null)).toBe(0);
  });
  it('К21 miniResult и серия: победа — серия + 1, ничья и поражение — 0; осталось 0:22 через 38 с', () => {
    expect(miniResult(state({ us: 2, them: 1 }))).toBe('win');
    expect(miniResult(state({ us: 1, them: 1 }))).toBe('draw');
    expect(miniResult(state({ us: 0, them: 1 }))).toBe('lose');
    expect(scoreMini(state({ us: 2, them: 1, streak: 3 }))).toBe(4);
    expect(scoreMini(state({ us: 1, them: 1, streak: 3 }))).toBe(0);
    expect(matchLeft(state({ startedAt: 0 }), 38000)).toBe('0:22');
    expect(matchLength()).toBe('1:00');
  });
  it('К21-Р52 часы матча: на гол стоят GOAL_PAUSE_MS, показ вычтен из времени матча, без гола часы идут как есть', () => {
    const c0 = freshClock();
    expect(clockAt(c0, 5000)).toEqual({ at: 5000, frozen: false });
    const c1 = freezeClock(c0, 5000, GOAL_PAUSE_MS);
    expect(c1).toEqual({ frozenUntil: 5000 + GOAL_PAUSE_MS, paused: GOAL_PAUSE_MS });
    expect(clockAt(c1, 5000 + GOAL_PAUSE_MS - 1).frozen).toBe(true);
    expect(clockAt(c1, 5000 + GOAL_PAUSE_MS).frozen).toBe(false); // показ кончился ровно сейчас — часы идут
    expect(clockAt(c1, 7000).at).toBe(7000 - GOAL_PAUSE_MS);
    // второй гол: вычеты складываются
    const c2 = freezeClock(c1, 8000, GOAL_PAUSE_MS);
    expect(c2.paused).toBe(2 * GOAL_PAUSE_MS);
    expect(clockAt(c2, 20000).at).toBe(20000 - 2 * GOAL_PAUSE_MS);
    // не гол (wait 0): состояние то же, часы не стоят
    expect(freezeClock(c1, 9000, 0)).toBe(c1);
    expect(clockAt(freezeClock(c0, 9000, 0), 9000).frozen).toBe(false);
  });
  it('К21 lineupOf: превью старта берёт тот же состав, что матч по этому зерну (не первые буквы по списку)', () => {
    const keys = ['ф', 'ы', 'в', 'а', 'о', 'л', 'д', 'ж'];
    let differs = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const lineup = lineupOf(keys, 11, seed);
      expect(lineup).toEqual(startMini({ keys, cur: 11 }, seed).team);
      expect(lineup).toHaveLength(4);
      if (lineup.join() !== keys.slice(0, 4).join()) differs++;
    }
    expect(differs).toBeGreaterThan(10);
    expect(lineupOf(keys, 11, 1)).not.toEqual(lineupOf(keys, 11, 2));
  });
  it('К21 matchLeft при ненулевом старте матча: осталось считается от startedAt (5 с и 43 с — те же 38 с — 0:22)', () => {
    expect(matchLeft(state({ startedAt: 5000 }), 43000)).toBe('0:22');
    expect(matchLeft(state({ startedAt: 5000 }), 5000)).toBe('1:00');
    expect(matchLeft(state({ startedAt: 5000 }), 200000)).toBe('0:00');
  });
  it('К21 finishMini: рекорд — серия побед; ноль рекордом не становится, монет нет', () => {
    const save = (): { ok: boolean } => ({ ok: true });
    const first = finishMini(undefined, save, 2, 'mini-1', '2026-11-19');
    expect(first.record).toBe('first');
    expect(first.score).toBe(2);
    expect(finishMini(undefined, save, 0, 'mini-2', '2026-11-19').record).toBe('same');
    // рекорд пишется именно в игру «mini», а не в чужую
    const base: Base = { ...baseDef.empty(), records: { mini: { n: 2, day: '2026-11-18' } }, day: '2026-11-19' };
    const saved: Base[] = [];
    const end = finishMini(sectionsOf(base), (patch) => (saved.push(patch.base as Base), { ok: true }), 5, 'mini-3', '2026-11-19');
    expect(end.record).toBe('beaten');
    expect(saved[0]?.records.mini?.n).toBe(5);
    expect(saved[0]?.records.keepy).toBeUndefined();
  });
  const tour = (n: number, kind = 'number'): Tour => ({ n, kind, medal: 2, first: 3, day: '2026-11-18' });
  const withTours = (tours: Tour[]) => ({ school: { data: { ...schoolDef.empty(), tours } } }) as unknown as Parameters<typeof tacticsOf>[0];
  it('К21 tacticsOf: тактики открывают туры «Школы» 4, 8, 12, 16 по последнему туру нумерации; повтор не считается; нет раздела — пусто', () => {
    const upTo = (n: number) => Array.from({ length: n }, (_, i) => tour(i + 1));
    expect(tacticsOf(undefined)).toEqual([]);
    expect(tacticsOf(withTours(upTo(3)))).toEqual([]);
    expect(tacticsOf(withTours(upTo(4)))).toEqual(['wing']);
    expect(tacticsOf(withTours(upTo(11)))).toEqual(['wing', 'press']);
    expect(tacticsOf(withTours(upTo(16)))).toHaveLength(4);
    expect(tacticsOf(withTours([...upTo(3), tour(40, 'repeat')]))).toEqual([]);
  });
  it('К21 tacticKey: стрелки — соседняя открытая (на краю стоит), цифры — по номеру, закрытая и чужая клавиша — без перемен', () => {
    const open = ['wing', 'press'];
    expect(tacticKey(open, 'wing', 'ArrowRight')).toBe('press');
    expect(tacticKey(open, 'wing', 'ArrowDown')).toBe('press');
    expect(tacticKey(open, 'press', 'ArrowLeft')).toBe('wing');
    expect(tacticKey(open, 'wing', 'ArrowLeft')).toBeNull();
    expect(tacticKey(open, 'press', 'ArrowRight')).toBeNull();
    expect(tacticKey(open, 'wing', '2')).toBe('press');
    expect(tacticKey(open, 'wing', '1')).toBeNull();
    expect(tacticKey(open, 'wing', '3')).toBeNull();
    expect(tacticKey(open, 'wing', '9')).toBeNull();
    expect(tacticKey(open, 'wing', 'a')).toBeNull();
    expect(tacticKey([], '', '1')).toBeNull();
  });

  it('К22 размер и состав матча = показанным на старте и выборе тактики: на любом уроке 6…32 команда — teamSize, состав — lineupOf по тому же зерну', () => {
    const keys = ['а', 'о', 'в', 'л', 'ы', 'д', 'ф', 'ж', 'п', 'р'];
    for (const cur of [6, 10, 11, 17, 27, 32]) {
      const lineup = lineupOf(keys, cur, 9);
      const match = startMini({ keys, cur, tactic: 'wing' }, 9).team;
      expect(match).toEqual(lineup);
      expect(match).toHaveLength(teamSize(cur));
    }
    expect(teamSize(17)).toBe(4);
  });

  it('К13 Момент 19 Вариант А: баланс base.json, ранний Пробел → earlySpace, holdRatio работает в атаке и в обороне', () => {
    expect(cfg.mini.shotBase).toBe(0.48);
    expect(cfg.mini.shotPerRank).toBe(0.04);
    expect(cfg.mini.tactics.wing.shotBonus).toBe(0.16);
    expect(cfg.mini.holdMs).toBe(3200);
    expect(cfg.mini.foeStepMs).toBe(2400);
    const s = startMini({ keys: ['а', 'о', 'л'], cur: 7, tactic: 'wing' }, 3, 1000);
    expect(shotChance(s)).toBeCloseTo(0.48);
    expect(shotChance({ ...s, prepared: true })).toBeCloseTo(0.64);
    const next = stepMini(s, { kind: 'key', key: ' ' }, 1500);
    expect(next.steals).toBe(0);
    expect(miniEvent(s, next, ' ')).toBe('earlySpace');
    expect(holdRatio(s, 1000)).toBe(1);
    expect(holdRatio(s, 1000 + 1600)).toBeCloseTo(0.5);
    expect(holdRatio(s, 1000 + 4000)).toBe(0);
    const def = stepMini(s, { kind: 'key', key: 'я' }, 1600);
    expect(holdRatio(def, 1600)).toBe(1);
    expect(holdRatio(def, 1600 + 1200)).toBeCloseTo(0.5);
  });

  it('К19 Момент 19 сейв вратаря: при отбитом ударе мяч сразу уходит в контратаку соперника и даёт событие saved', () => {
    let found = false;
    for (let seed = 1; seed <= 30 && !found; seed++) {
      const s0 = startMini({ keys: ['а', 'о', 'л'], cur: 7 }, seed, 1000);
      const ready: MiniState = { ...s0, holder: 2, passes: 2 };
      const after = stepMini(ready, { kind: 'key', key: ' ' }, 1400);
      if (after.lastShot?.goal === false) {
        found = true;
        expect(after.foe).not.toBeNull();
        expect(miniEvent(ready, after, ' ')).toBe('saved');
      }
    }
    expect(found).toBe(true);
  });

  it('К19 Момент 19 Вариант А: своя клавиша → selfPass; нападающий в зоне удара; после удара ротация буквы форварда и работа всего пула клавиш', () => {
    const s = startMini({ keys: ['а', 'о', 'в', 'л', 'ы', 'д'], cur: 7 }, 3, 1000);
    const same = stepMini(s, { kind: 'key', key: s.team[s.holder]! }, 1200);
    expect(same.steals).toBe(0);
    expect(same.holder).toBe(s.holder);
    expect(miniEvent(s, same, s.team[s.holder])).toBe('selfPass');
    for (const n of [2, 3, 4] as const) {
      for (const xy of [SPOTS[n]!.our.at(-1)!, WING_SPOTS[n]!.at(-1)!]) {
        const pt = at(xy);
        expect(pt.x).toBeGreaterThanOrEqual(ZONE.x + 35);
        expect(pt.x).toBeLessThanOrEqual(ZONE.x + ZONE.w - 35);
        expect(pt.y).toBeGreaterThanOrEqual(ZONE.y + 35);
        expect(pt.y).toBeLessThanOrEqual(ZONE.y + ZONE.h - 35);
      }
    }
    // Ротация букв после удара в 4×4: буква форварда меняется на каждом розыгрыше, и за 6 розыгрышей задействованы все 6 клавиш пула.
    const pool = ['а', 'о', 'в', 'л', 'ы', 'д'];
    const seen = new Set<string>();
    let m = startMini({ keys: pool, cur: 11 }, 4, 1000);
    let now = 1000;
    for (let r = 0; r < 6; r++) {
      for (const ch of m.team) seen.add(ch);
      const prevFwd = m.team.at(-1)!;
      const open1 = openTargets(m)[0]!;
      expect(blockedTargets(m).length).toBeGreaterThan(0);
      m = stepMini(m, { kind: 'key', key: m.team[open1]! }, (now += 400));
      m = stepMini(m, { kind: 'key', key: m.team.at(-1)! }, (now += 400));
      m = stepMini(m, { kind: 'key', key: ' ' }, (now += 400));
      expect(m.holder).toBe(0);
      expect(m.team.at(-1)).not.toBe(prevFwd);
      if (m.foe != null) m = stepMini(m, { kind: 'key', key: guardKey(m)! }, (now += 300));
    }
    expect(seen.size).toBe(pool.length);
    // Оборона: нажатие буквы защитника перехватывает мяч и даёт событие recover.
    const lost = stepMini(m, { kind: 'key', key: 'я' }, (now += 300));
    expect(lost.foe).not.toBeNull();
    const rec = stepMini(lost, { kind: 'key', key: guardKey(lost)! }, now + 300);
    expect(miniEvent(lost, rec, guardKey(lost)!)).toBe('recover');
    expect(rec.foe).toBeNull();
  });

  it('К19 Момент 19 геометрия фишек: во всех фазах атаки и обороны для 2×2, 3×3 и 4×4 любая пара фишек и вратарей разнесена минимум на 120 px', () => {
    const check = (label: string, res: ReturnType<typeof layoutOf>) => {
      const all = [...res.our, ...res.foes, LEFT_GK, RIGHT_GK];
      for (let i = 0; i < all.length; i++) {
        for (let j = i + 1; j < all.length; j++) {
          const a = all[i]!;
          const b = all[j]!;
          const dist = Math.hypot(a.x - b.x, a.y - b.y);
          expect(dist, `${label}: пара (${i}, ${j}) слишком близко (${dist.toFixed(1)} px)`).toBeGreaterThanOrEqual(120);
        }
      }
    };

    for (const size of [2, 3, 4]) {
      for (let holder = 0; holder < size; holder++) {
        for (const prepared of [false, true]) {
          for (const blocked of [1, 2, null]) {
            check(`атака ${size}×${size} holder=${holder} prepared=${String(prepared)} blocked=${String(blocked)}`, layoutOf({ size, holder, prepared, blocked }));
          }
        }
      }
      for (let foeHolder = 0; foeHolder < size; foeHolder++) {
        for (let guard = 0; guard < size; guard++) {
          for (const stepsLeft of [1, 2, 3]) {
            check(`оборона ${size}×${size} holder=${foeHolder} guard=${guard} stepsLeft=${stepsLeft}`, layoutOf({ size, holder: 0, foe: { holder: foeHolder, guard, stepsLeft, since: 0 } }));
          }
        }
      }
    }
  });
});
