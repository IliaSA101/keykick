/**
 * Праздник после матча (071 Т7, 068-Р15): факты из разницы сохранения до и после, звено `celebrate` цепочки итога, Дом с одним
 * праздником (М4 и метка «новое», без окон), на входе — не больше двух.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { courseLessons } from '../course/yard';
import { afterResult } from '../../src/engine/day/chain';
import { albumDef } from '../../src/engine/album/section';
import { ruCourseDef } from '../../src/engine/course/section';
import { dayDef } from '../../src/engine/day/section';
import { formDef } from '../../src/engine/form/section';
import { houseState, stadiumDef, type HomeInput } from '../../src/engine/home';
import { coachDef } from '../../src/engine/coach/section';
import type { MatchSave } from '../../src/engine/match';
import { walletDef } from '../../src/engine/rewards/section';
import { schoolDef } from '../../src/engine/school/section';
import { celebrateFacts, ENTRY_LIMIT, type CelebrateSnap } from '../../src/engine/story';
import { celebrateOf, clearFestival, festivalFresh, festivalNow, festivalOnEntry, festivalPending, freshHouses, setFestival, stageFestival } from '../../src/app/home/celebrate';
import { providedExtras } from '../../src/app/home/provide';
import { chainNext, READY_STEPS } from '../../src/app/result/chain';

const snap = (over: Partial<CelebrateSnap> = {}): CelebrateSnap => ({ built: 1, golds: 0, milestones: 0, prizes: 0, ranks: 0, ...over });
const ORDER = courseLessons.map((l) => l.id);
const pack = { order: ORDER, friendly: new Set<string>() };
const save = (cur: number): MatchSave => ({
  course: { ...ruCourseDef.empty(), current: ORDER[cur - 1]! }, wallet: walletDef.empty(), day: dayDef.empty(), school: schoolDef.empty(),
  form: formDef.empty(), coach: coachDef.empty(), stadium: stadiumDef.empty(), album: albumDef.empty(),
});
const chain = { album: { packs: 0, shown: 0 }, day: { todayN: 2 } };

afterEach(() => clearFestival());

describe('К1 071 Т7: факты праздника из разницы до и после', () => {
  it('К1: каждая разница даёт свой праздник, равные слепки — никакого (тот же матч дважды не празднуется)', () => {
    // Ловит: праздник от одного состояния, а не от разницы — после F5 и повторного свистка ступень «растёт» снова.
    expect(celebrateFacts(snap(), snap({ built: 2 }))).toMatchObject({ stage: true, gold: false, stadium: false });
    expect(celebrateFacts(snap(), snap({ golds: 1 }))).toMatchObject({ gold: true, stadium: true, stage: false });
    expect(celebrateFacts(snap({ golds: 1 }), snap({ golds: 2 }))).toMatchObject({ gold: true, stadium: false });
    expect(celebrateFacts(snap(), snap({ milestones: 1 }))).toMatchObject({ milestone: true });
    expect(celebrateFacts(snap(), snap({ prizes: 1 }))).toMatchObject({ kit: true });
    expect(celebrateFacts(snap(), snap({ ranks: 1 }))).toMatchObject({ rank: true });
    const same = snap({ built: 3, golds: 2, prizes: 1, ranks: 4, milestones: 2 });
    expect(Object.values(celebrateFacts(same, same)).some(Boolean)).toBe(false);
  });

  it('К1: слепок из сохранения — урок за порогом ступени строит её, тот же урок — нет', () => {
    // Ловит: слепок не видит ступень (номер урока не доходит до `builtOf`) — М4 не играет после матча.
    const f = celebrateOf(pack, '2026-11-20');
    expect(f(save(5), save(6)).stage).toBe(true); // ступень «marking» строится после урока 5
    expect(f(save(6), save(6)).stage).toBe(false);
    expect(f(save(3), save(4)).stage).toBe(false); // внутри ступени ничего не растёт
  });
});

describe('К2 071 Т7: праздник доходит до Дома', () => {
  it('К2: матч, построивший ступень, даёт звено `celebrate` в `afterResult` и в цепочке итога', () => {
    // Ловит: праздник не доходит до Дома — звено есть в движке, но цепочка его пропускает или факты никто не задаёт.
    expect(chainNext(chain, false, null, 0)).toBeNull(); // без праздника звеньев нет
    setFestival(celebrateOf(pack, '2026-11-20')(save(5), save(6)));
    expect(festivalPending()).toBe(true);
    expect(afterResult(chain, { schoolOpen: false, celebrate: festivalPending() }, 0)).toEqual(['celebrate']);
    expect(READY_STEPS).toContain('celebrate');
    expect(chainNext(chain, false, null, 0)).toEqual({ step: 'celebrate', path: '/home' });
    expect(chainNext(chain, false, 'celebrate', 0)).toBeNull();
  });

  it('К2: праздник идёт после пака и перед «Туром»; без праздника «Тур ждёт» как прежде', () => {
    // Ловит: праздник вытесняет пак или тур из цепочки.
    const s = { album: { packs: 2, shown: 1 }, day: { todayN: 1 } };
    expect(chainNext(s, true, null, 0)?.step).toBe('pack');
    expect(chainNext(s, true, 'pack', 0)?.step).toBe('tourWaits');
    setFestival({ stage: true });
    expect(chainNext(s, true, 'pack', 0)?.step).toBe('celebrate');
    expect(chainNext(s, true, 'celebrate', 0)?.step).toBe('tourWaits');
  });

  it('К2: ступень среди показанных — Дом играет М4', () => {
    // Ловит: праздник «ступень» не включает рост на Доме.
    expect(stageFestival()).toBe(false);
    setFestival({ stage: true });
    expect(stageFestival()).toBe(true);
  });
});

describe('К3 071 Т7: на входе в Дом — не больше двух', () => {
  const input = (extras: HomeInput['extras']): HomeInput => ({ cur: 10, day: 3, matchesToday: 1, played: 9, stars: {}, best: 0, coins: 0, fans: 0, bought: [], friendly: false, round: null, end: false, region: false, pause5: false, extras });

  it('К3: три праздника — два показаны, третий метка «новое» на здании', () => {
    // Ловит: все три показаны сразу, либо третий пропал без метки.
    setFestival({ gold: true, milestone: true, kit: true });
    const e = festivalNow();
    expect(e.show).toHaveLength(ENTRY_LIMIT);
    expect(e.show).toEqual(['gold', 'milestone']);
    expect(e.news).toEqual(['kit']);
    expect(festivalFresh()).toEqual(['locker']);
    expect(houseState('locker', input(providedExtras())).mark).toBe('new');
    expect(houseState('school', input(providedExtras())).mark).toBe('');
  });

  it('К3: два праздника — меток нет; метка не перекрывает замок и свою метку здания', () => {
    // Ловит: метка «новое» на закрытом здании и затирание метки «свежая газета».
    setFestival({ stage: true, kit: true });
    expect(festivalFresh()).toEqual([]);
    expect(houseState('locker', input(providedExtras())).mark).toBe('');
    const base = { ...input({ fresh: ['school'] }), day: 1, played: 0, matchesToday: 0 };
    expect(houseState('school', base).lock).not.toBeNull();
    expect(houseState('school', base).mark).toBe('');
    expect(freshHouses(['milestone', 'kit', 'rank'])).toEqual(['museum', 'locker']);
  });
});

describe('К4 071 Т7: перезагрузка не повторяет праздник', () => {
  it('К4: после ухода с Дома (и после F5) праздника нет — звена, метки и роста тоже', () => {
    // Ловит: праздник живёт дольше одного Дома — M4 и метка «новое» повторяются при каждом входе.
    setFestival({ stage: true, gold: true, kit: true });
    expect(festivalNow().show).toHaveLength(2);
    clearFestival(); // Дом ушёл с экрана; после F5 память вкладки пуста так же
    expect(festivalPending()).toBe(false);
    expect(stageFestival()).toBe(false);
    expect(festivalFresh()).toEqual([]);
    expect(providedExtras()).toEqual({});
    expect(chainNext(chain, false, null, 0)).toBeNull();
  });

  it('К4: итог без праздника затирает прежний', () => {
    // Ловит: праздник прошлого матча всплывает после следующего, где ничего не выросло.
    setFestival({ stage: true });
    setFestival(undefined);
    expect(festivalPending()).toBe(false);
  });
});

describe('071 Т14: праздник «форма» от призовых', () => {
  it('Ловит: форма, выданная матчем (p-star1), не доходит до праздника kit', () => {
    // Ловит: `celebrateOf` не видит прибавку `album.prize` из `finishMatch`.
    const lessons = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`ru.yard.z${i}`, { stars: i < 9 ? (3 as const) : (2 as const), best: 0, tries: 1, fails: 0 }]));
    const before = { ...save(5), course: { ...ruCourseDef.empty(), current: ORDER[4]!, lessons } };
    const after = { ...before, album: { ...before.album, prize: ['p-star1'] } };
    expect(celebrateOf(pack, '2026-11-18')(before, after).kit).toBe(true);
    expect(celebrateOf(pack, '2026-11-18')(before, before).kit).toBeFalsy();
  });

  it('Ловит: выдача при входе без праздника kit', () => {
    // Ловит: вход Дома не зовёт праздник на выданное при открытии игрока; затирает праздник итога; зовёт на пустую выдачу.
    festivalOnEntry([]);
    expect(festivalPending()).toBe(false);
    festivalOnEntry(['p-star1']);
    expect(festivalNow().show).toEqual(['kit']);
    setFestival({ stage: true });
    festivalOnEntry(['p-star2']);
    expect(stageFestival()).toBe(true);
  });
});
