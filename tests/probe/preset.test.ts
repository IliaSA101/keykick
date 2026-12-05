/**
 * Постановка прогресса для проверки (069 Т2, К4): сетка входов даёт годный конверт, урок N — N-й id, Кубок — только функциями раздела.
 */
import { describe, expect, it } from 'vitest';
import { SECTIONS } from '../../src/app/save/sections';
import pack from '../../src/content/packs/ru.yard/lessons.json';
import { markShownTo } from '../../src/engine/album/award';
import { albumDef, type Album } from '../../src/engine/album/section';
import { awardRound, claimPack, emptyCup, recordKo, recordTour, roundStates, type Cup, type RoundKey } from '../../src/engine/cup';
import { emptyStadium } from '../../src/engine/home/section';
import type { AlbumPurse } from '../../src/engine/rewards/cash';
import { emptySchool } from '../../src/engine/school/section';
import { CUP_STATES, cupAt, cupSectionsAt, defaultDay, presetPatch, type CupState, type ProbeInput } from '../../src/engine/probe/preset';
import { gameDay } from '../../src/app/home/input';
import { createPlayer, envelopeProblems, writePlayer } from '../../src/engine/save/envelope';

const ORDER: readonly string[] = pack.order;
const TODAY = '2026-11-18';
const CTX = { order: ORDER, dayAgo: (ago: number) => new Date(Date.parse(TODAY) - ago * 86400e3).toISOString().slice(0, 10), now: Date.parse('2026-11-18T10:00:00Z') };
const input = (over: Partial<ProbeInput> = {}): ProbeInput => ({ lesson: 1, stars: 3, coins: 500, fans: 0, day: 1, todayN: 0, cup: 'none', bought: false, ...over });
const envOf = (patch: Record<string, unknown>) => writePlayer(createPlayer({ pid: 'p1', name: 'Саша' }, SECTIONS), patch);

describe('069-Т2-К4: presetPatch', () => {
  it('К4 сетка входов (урок × звёзды × Кубок × монеты × вещи) — конверт без замечаний', () => {
    // Ловит: постановка пишет раздел, который `check` отвергает, — «Поставить» упало бы в `invalid` на живом сохранении.
    const lessons = [1, 2, 17, 30, ORDER.length, ORDER.length + 1];
    let n = 0;
    for (const lesson of lessons)
      for (const stars of [0, 1, 2, 3] as const)
        for (const cup of CUP_STATES)
          for (const coins of [0, 500])
            for (const bought of [false, true]) {
              const why = envelopeProblems(envOf(presetPatch(input({ lesson, stars, cup, coins, bought, day: defaultDay(lesson), todayN: lesson % 3 }), CTX)), SECTIONS);
              expect(why, `урок ${lesson}, звёзды ${stars}, Кубок ${cup}`).toEqual([]);
              n++;
            }
    expect(n).toBe(lessons.length * 4 * CUP_STATES.length * 2 * 2);
  });

  it('К4 урок N → current — N-й id порядка, пройдены все прежние; «Двор пройден» — последний текущий и все пройдены', () => {
    // Ловит: сдвиг на единицу (поставили урок 30 — Дом показывает 29 или 31), снятие звёзд у части прежних уроков.
    const at = (lesson: number) => presetPatch(input({ lesson, stars: 2, day: 10 }), CTX)['course:ru'] as { current: string; lessons: Record<string, { stars: number; done: string }> };
    const c30 = at(30);
    expect(c30.current).toBe(ORDER[29]);
    expect(Object.keys(c30.lessons)).toEqual(ORDER.slice(0, 29));
    expect(Object.values(c30.lessons).every((m) => m.stars === 2)).toBe(true);
    expect(at(1).current).toBe(ORDER[0]);
    expect(Object.keys(at(1).lessons)).toEqual([]);
    const all = at(ORDER.length + 1);
    expect(all.current).toBe(ORDER[ORDER.length - 1]);
    expect(Object.keys(all.lessons)).toEqual([...ORDER]);
    // вход вне границ зажимается, а не пишет мусор
    expect(at(999).current).toBe(ORDER[ORDER.length - 1]);
    expect(at(-5).current).toBe(ORDER[0]);
  });

  it('К4 Кубок — ровно то, что получилось бы вызовами раздела (recordTour, recordKo, claimPack) в нужном порядке', () => {
    // Ловит: Кубок собран руками (поле на поле) — состояние, до которого игра дойти не может; расхождение паков и титула.
    const D = '2026-11-18';
    const group = (n: number): Cup => {
      let c = emptyCup();
      const scores: [number, number][] = [[2, 1], [1, 1], [1, 1]];
      for (let t = 1; t <= n; t++) c = recordTour(c, t, scores[t - 1]![0], scores[t - 1]![1]);
      return c;
    };
    const ko = (c: Cup, rounds: ('r16' | 'qf' | 'sf' | 'f')[], f = [2, 1]): Cup => {
      for (const r of rounds) c = recordKo(c, r, r === 'f' ? f[0]! : 2, r === 'f' ? f[1]! : 1, null, D);
      return c;
    };
    const packs = (c: Cup, keys: Cup['packs']): Cup => keys.reduce((acc, k) => claimPack(acc, k).cup, c);
    const want: Record<CupState, Cup> = {
      none: emptyCup(),
      tour1: packs(group(1), ['g1']),
      group: packs(group(3), ['g1', 'g2', 'g3']),
      r16: packs(ko(group(3), ['r16']), ['g1', 'g2', 'g3', 'r16']),
      qf: packs(ko(group(3), ['r16', 'qf']), ['g1', 'g2', 'g3', 'r16', 'qf']),
      sf: packs(ko(group(3), ['r16', 'qf', 'sf']), ['g1', 'g2', 'g3', 'r16', 'qf', 'sf']),
      'final-lost': packs(ko(group(3), ['r16', 'qf', 'sf', 'f'], [1, 2]), ['g1', 'g2', 'g3', 'r16', 'qf', 'sf']),
      title: packs(ko(group(3), ['r16', 'qf', 'sf', 'f']), ['g1', 'g2', 'g3', 'r16', 'qf', 'sf', 'f']),
    };
    for (const state of CUP_STATES) expect(cupAt(state, D), state).toEqual(want[state]);
    expect(cupAt('title', D)).toMatchObject({ title: 'gold', titleDay: D });
    expect(cupAt('final-lost', D)).toMatchObject({ title: 'silver', titleDay: null });
    // в раздел игрока Кубок попадает как есть
    expect(presetPatch(input({ cup: 'sf' }), CTX).cup).toEqual(want.sf);
  });

  it('К4 «финал»: полуфинал выигран, финал открыт — состояние Кубка видит правило раундов', () => {
    // Ловит: ярлык «финал» ставит не то (финал уже сыгран или полуфинал ещё впереди) — владелец откроет Дом без «финал впереди».
    const cup = presetPatch(input({ lesson: 33, cup: 'sf' }), CTX).cup as Cup;
    expect(roundStates(cup, { cur: 33, dayN: 20 })).toEqual(['won', 'won', 'won', 'won', 'won', 'won', 'open']);
  });

  it('К4 день и вещи: день не меньше 1, «сегодня» только при матчах сегодня, вещи — по урокам каталога', () => {
    // Ловит: день 0 или «сегодня» без матчей (ритм дня «пальцы устали» на пустом дне), вещи, закрытые на этом уроке.
    const d0 = presetPatch(input({ lesson: 1, day: 0 }), CTX).day as { days: number; today: string | null; played: number };
    // игры ещё не было (урок 1, матчей нет): дня нет совсем — Дом начнёт с дня 1, а не со 2-го (К4: игровой день как у образца)
    expect(d0).toMatchObject({ days: 0, today: null, played: 0 });
    const d2 = presetPatch(input({ lesson: 17, day: 9, todayN: 2 }), CTX).day as { today: string; todayN: number; played: number };
    expect(d2).toMatchObject({ today: TODAY, todayN: 2 });
    expect(d2.played).toBeGreaterThanOrEqual(2);
    const d3 = presetPatch(input({ lesson: 17, day: 9, todayN: 0 }), CTX).day as { today: string; todayN: number };
    // игровой день — `days` при «сегодня» = сегодня (образец кадров, `states.mjs:423`): со вчерашним днём Дом показал бы день на 1 больше
    expect(d3.today).toBe(TODAY);
    const none = presetPatch(input({ lesson: 1, bought: true }), CTX).shop as { bought: string[] };
    const all = presetPatch(input({ lesson: 30, bought: true }), CTX).shop as { bought: string[] };
    expect(none.bought.length).toBeLessThan(all.bought.length);
    expect(presetPatch(input({ lesson: 30 }), CTX).shop).toEqual({ bought: [] });
  });

  it('К4 игровой день Дома — ровно введённый, матчей не меньше дней, «пальцы» не мешают', () => {
    // Ловит: сдвиг дня на 1 (урок 1 без матчей → Дом на дне 2 с «новым» Школы; урок 2 с днём 50 при 2 сыгранных матчах — меньше матчей, чем дней).
    for (const [lesson, day, todayN] of [[1, 1, 0], [2, 50, 0], [17, 9, 0], [17, 9, 2], [30, 40, 1]] as const) {
      const d = presetPatch(input({ lesson, day, todayN }), CTX).day as { days: number; today: string | null; played: number };
      if (lesson === 1 && todayN === 0) {
        expect(gameDay(d as never, TODAY), 'урок 1 без матчей').toBe(1);
        continue;
      }
      expect(gameDay(d as never, TODAY), `урок ${lesson}, день ${day}`).toBe(day);
      expect(d.played, `урок ${lesson}, день ${day}`).toBeGreaterThanOrEqual(d.days);
    }
  });

  it('К4 матчей не меньше туров и раундов Кубка: «чемпион» на уроке 1 — все 7 матчей сыграны', () => {
    // Ловит: Кубок собран, а `played` меньше его матчей (счёт матчей Базы и ритм дня не сходятся с Кубком).
    const d = presetPatch(input({ lesson: 1, day: 1, cup: 'title' }), CTX).day as { played: number; days: number; today: string };
    expect(d.played).toBeGreaterThanOrEqual(7);
    expect(d.today).toBe(TODAY);
    for (const state of CUP_STATES) {
      const need = cupSectionsAt(state, TODAY).matches;
      expect((presetPatch(input({ lesson: 1, cup: state }), CTX).day as { played: number }).played, state).toBeGreaterThanOrEqual(need);
    }
  });

  it('К4 альбом Кубка — то, что дала бы цепочка вызовов игры: пак за каждый выигранный раунд и призовые формы', () => {
    // Ловит: Кубок «чемпион» с забранными паками и пустым альбомом — игра их уже не выдаст (паки и формы потеряны насовсем).
    let purse: AlbumPurse = { wallet: { coins: 0, rest: 0, paid: [] }, school: emptySchool(), stadium: emptyStadium(), album: albumDef.empty() };
    let cup = emptyCup();
    const step = (round: RoundKey, next: Cup): void => {
      cup = next;
      const a = awardRound(purse, cup, round);
      purse = a.purse;
      cup = a.cup;
    };
    step('g1', recordTour(cup, 1, 2, 1));
    step('g2', recordTour(cup, 2, 1, 1));
    step('g3', recordTour(cup, 3, 1, 1));
    for (const r of ['r16', 'qf', 'sf', 'f'] as const) step(r, recordKo(cup, r, 2, 1, null, TODAY));
    const album = (st: CupState) => presetPatch(input({ cup: st }), CTX).album as Album;
    expect(album('title')).toEqual(markShownTo(purse.album, purse.album.packs));
    expect(album('title')).toMatchObject({ packs: 7, shown: 7, prize: ['p-turq', 'p-red', 'p-ystars', 'p-champ'] });
    expect(album('final-lost')).toMatchObject({ packs: 6, prize: ['p-turq', 'p-red'] });
    expect(album('qf')).toMatchObject({ packs: 5, prize: ['p-turq'] });
    expect(album('none')).toEqual({ packs: 0, shown: 0, worn: null, prize: [], boots: null });
    // и конверт с таким альбомом принят проверкой
    for (const st of CUP_STATES) expect(envelopeProblems(envOf(presetPatch(input({ cup: st }), CTX)), SECTIONS), st).toEqual([]);
  });
});
