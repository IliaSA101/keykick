/**
 * Вход Дома из разделов (065 Т7, К-Д): `app/home/input.ts` собирает `HomeInput` из разделов сеанса. На фикстурах стенда
 * (`tests/fixtures/accepted/home.*.json`) поля, которые считаются из разделов, совпадают с входом макета (`fx.home`).
 * Метка «К7» — кадры Дома собираются из сохранения, а не подкладываются целиком.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { rivalName, tabloLine } from '../../src/app/home/texts';
import { currentLesson, gameDay, homeInputOf, pausedLong } from '../../src/app/home/input';
import { previewInputOf } from '../../src/app/home/preview';
import { bannerText, homeSpriteKind, isDecorFile, newStepId, rng, sceneOf, seatsOf, shieldOf, stepGrew } from '../../src/app/home/scene';
import { stepCropOf, stepHitsOf } from '../../src/components/home/geometry';
import { feetOf, keeperFile, nextGroupFrom, teamOf } from '../../src/app/home/team';
import cfg from '../../src/content/yard.json';
import { homeView } from '../../src/engine/home';
import type { HomeInput } from '../../src/engine/home/input';
import { albumDef } from '../../src/engine/album/section';
import { emptyCup } from '../../src/engine/cup';
import { emptyDay } from '../../src/engine/day/section';
import { closeCoachLine, coachLine, coachLineId, pauseFrom } from '../../src/app/home/coachLine';
import { tipText } from '../../src/app/coach/tip';
import { fill } from '../../src/app/home/texts';
import { emptyCoach } from '../../src/engine/coach/section';
import { emptyForm } from '../../src/engine/form/rank';
import { FIRSTS_MAX, seenDef, type Seen } from '../../src/engine/seen/section';
import { ru } from '../../src/i18n/ru';
import { courseLessons } from '../course/yard';

const dir = new URL('../fixtures/accepted/', import.meta.url);
const lessons = JSON.parse(readFileSync(new URL('../../src/content/packs/ru.yard/lessons.json', import.meta.url), 'utf8')) as { order: string[]; lessons: Record<string, { friendly?: boolean }> };
const facts = { order: lessons.order, friendly: new Set(Object.entries(lessons.lessons).filter(([, l]) => l.friendly).map(([id]) => id)) };
type Fx = { clock: { day: string }; sections: Record<string, never>; home: Record<string, unknown> };
const fixtures = readdirSync(dir).filter((f) => f.startsWith('home.')).map((f) => [f, JSON.parse(readFileSync(new URL(f, dir), 'utf8')) as Fx] as const);

describe('вход Дома из разделов', () => {
  it.each(fixtures)('К7 %s: урок, день, матчи, звёзды, монеты, болельщики — из разделов', (_f, fx) => {
    const s = fx.sections as never as { 'course:ru': never; day: never; wallet: never; stadium: never };
    const i = homeInputOf({ course: s['course:ru'], day: s.day, wallet: s.wallet, stadium: s.stadium }, facts, {}, fx.clock.day);
    const h = fx.home as { cur: number; day: number; matchesToday: number; played: number; stars: Record<string, number>; coins: number; fans: number; pause5: boolean };
    expect(i.cur).toBe(h.cur);
    expect(i.matchesToday).toBe(h.matchesToday);
    expect(i.played).toBe(h.played);
    expect(i.coins).toBe(h.coins);
    expect(i.fans).toBe(h.fans);
    expect(i.pause5).toBe(h.pause5);
    for (const [n, st] of Object.entries(h.stars)) if (st > 0) expect(i.stars[Number(n)]).toBe(st);
  });

  it('К7 край: current вне порядка — первый непройденный; Двор пройден — 33', () => {
    const done = (ids: string[]) => Object.fromEntries(ids.map((id) => [id, { stars: 1 as const, best: 0, tries: 1, done: '2026-11-10' }]));
    const three = done(facts.order.slice(0, 3));
    expect(currentLesson({ current: 'ru.yard.нет', lessons: three, archive: {}, leaguesDone: {} }, facts.order)).toBe(4);
    const all = done(facts.order);
    expect(currentLesson({ current: facts.order[31]!, lessons: all, archive: {}, leaguesDone: {} }, facts.order)).toBe(33);
    expect(currentLesson({ current: 'x', lessons: all, archive: {}, leaguesDone: {} }, facts.order)).toBe(33);
  });

  it('К7 край: купленное в Лавке доходит до входа Дома; нет раздела shop — ничего не куплено', () => {
    // Ловит: подмену `bought: []` во входе (Лавка пишет раздел shop, а мечта, сцена и вид Дома его не видят).
    const [, fx] = fixtures[0]!;
    const s = fx.sections as never as { 'course:ru': never; day: never; wallet: never; stadium: never };
    const sections = { course: s['course:ru'], day: s.day, wallet: s.wallet, stadium: s.stadium };
    expect(homeInputOf({ ...sections, shop: { bought: ['drum'] } }, facts, {}, fx.clock.day).bought).toEqual(['drum']);
    expect(homeInputOf(sections, facts, {}, fx.clock.day).bought).toEqual([]);
  });

  it('071 Т8: сохранение → Дом — выбранная пара доходит до входа и ног игроков; кубковая без титула не надевается', () => {
    // Ловит: вход Дома игнорирует `album.boots` (ноги всегда в лучших купленных) или принимает кубковую пару без золотого титула.
    const [, fx] = fixtures.find(([f]) => f.includes('end')) ?? fixtures[0]!;
    const s = fx.sections as never as { 'course:ru': never; day: never; wallet: never; stadium: never };
    const base = { course: s['course:ru'], day: s.day, wallet: s.wallet, stadium: s.stadium, shop: { bought: ['boots-yard', 'boots-box'] } };
    const album = (boots: 'basic' | 'yard' | 'cup' | null) => ({ ...albumDef.empty(), boots });
    const feet = (i: HomeInput): string[] => sceneOf(i, homeView(i), 7).team.map((p) => p.file).filter((f) => /team-p\d+[sbx]\.webp$/.test(f)).map((f) => f.slice(-6, -5));
    const none = homeInputOf(base, facts, {}, fx.clock.day);
    expect(none.boots).toBe('box'); // не выбирал — лучшая купленная
    expect(new Set(feet(none))).toEqual(new Set(['x']));
    const basic = homeInputOf({ ...base, album: album('basic') }, facts, {}, fx.clock.day);
    expect(basic.boots).toBe('basic');
    expect(new Set(feet(basic))).toEqual(new Set(['s']));
    expect(homeInputOf({ ...base, album: album('cup') }, facts, {}, fx.clock.day).boots).toBe('box'); // титула нет
    expect(homeInputOf({ ...base, album: album('cup'), cup: { ...emptyCup(), title: 'silver', titleDay: null } }, facts, {}, fx.clock.day).boots).toBe('box');
    const gold = homeInputOf({ ...base, album: album('cup'), cup: { ...emptyCup(), title: 'gold', titleDay: '2026-01-01' } }, facts, {}, fx.clock.day);
    expect(gold.boots).toBe('cup');
    expect(new Set(feet(gold))).toEqual(new Set(['b'])); // у игроков Дома — «дворовые» (071-Р41)
  });

  it('068-Т9-К18 праздник Дома и Карты — в игровой день титула; назавтра гаснет; серебро и без титула — нет', () => {
    // Ловит: вход Дома без `festive` (плашка и свет Карты не загорятся); праздник, не гаснущий назавтра; праздник у серебра.
    const [, fx] = fixtures[0]!;
    const s = fx.sections as never as { 'course:ru': never; day: never; wallet: never; stadium: never };
    const base = { course: s['course:ru'], day: s.day, wallet: s.wallet, stadium: s.stadium };
    const cup = (title: 'gold' | 'silver' | null) => ({ ...emptyCup(), title, titleDay: title === null ? null : '2026-11-20' });
    expect(homeInputOf({ ...base, cup: cup('gold') }, facts, {}, '2026-11-20').festive).toBe(true);
    expect(homeInputOf({ ...base, cup: cup('gold') }, facts, {}, '2026-11-21').festive).toBe(false);
    expect(homeInputOf({ ...base, cup: cup('silver') }, facts, {}, '2026-11-20').festive).toBe(false);
    expect(homeInputOf(base, facts, {}, '2026-11-20').festive).toBe(false);
  });

  it('К7 край: день по счёту и пауза ≥ 5 дней', () => {
    const d = { ...emptyDay(), played: 4, days: 3, today: '2026-11-10', todayN: 1, last: Date.parse('2026-11-10T12:00:00Z') };
    expect(gameDay(d, '2026-11-10')).toBe(3);
    expect(gameDay(d, '2026-11-11')).toBe(4);
    expect(pausedLong(d, '2026-11-14')).toBe(false);
    expect(pausedLong(d, '2026-11-15')).toBe(true);
    expect(pausedLong(emptyDay(), '2026-11-15')).toBe(false);
  });
});

describe('сцена Дома', () => {
  const input = (cur: number, fans: number) => ({ cur, day: 5, matchesToday: 1, played: 20, stars: {}, best: 0, coins: 0, fans, bought: [], friendly: false, round: null, end: false, region: false, pause5: false, extras: {} });

  it('К7: основа — по числу построенных ступеней, люди — по болельщикам, повтор с тем же семенем одинаков', () => {
    const i = input(19, 6000);
    const v = homeView(i);
    const a = sceneOf(i, v, 7);
    expect(a.base).toBe(`art/home/base-${v.stadium.built}.webp`);
    expect(a.people.length).toBeGreaterThan(0);
    expect(sceneOf(i, v, 7)).toEqual(a);
    const none = input(19, 0);
    expect(sceneOf(none, homeView(none), 7).people).toHaveLength(0);
  });

  // Убранство Дома из макета (068 Т9-6б, Р86–Р89). Ловит: возврат старого порядка (флаги и белые флажки закрывают золото),
  // флажки на сетке под золотом забора, пропавшие вывеска, растяжка или сиденья клуба.
  const BOUGHT = ['gate-sticker', 'center-circle', 'seats-club', 'net-flags', 'graffiti', 'drum', 'goal-anim', 'banner', 'garland'];
  const full = (cur: number, over: Partial<HomeInput> = {}) => {
    const stars = Object.fromEntries(Array.from({ length: 32 }, (_, k) => [k + 1, 3]));
    return { ...input(cur, 37300), stars, bought: BOUGHT, extras: { emblemN: 10 }, ...over };
  };
  const keys = (cur: number, over: Partial<HomeInput> = {}) => {
    const i = full(cur, over);
    const sc = sceneOf(i, homeView(i), 7);
    return { under: sc.under.map((p) => p.key), over: sc.over.map((p) => p.key) };
  };

  it('К13 071 Т10 Ловит: звезда на флагах (золото 8 ступеней 8–10) на красной палитре не рисуется; на остальных и без формы — есть', () => {
    const i = full(33);
    const v = homeView(i);
    const has = (look: Parameters<typeof sceneOf>[3]) => [...sceneOf(i, v, 7, look).over, ...sceneOf(i, v, 7, look).under].some((p) => p.key === 'gold8');
    expect(has(null)).toBe(true);
    expect(has({ hue: 218, metal: 'silver', star: true })).toBe(true);
    expect(has({ hue: 350, metal: 'gold', star: false })).toBe(false);
    expect(sceneOf(i, v, 7, { hue: 350, metal: 'gold', star: false }).over.some((p) => p.key === 'gold7')).toBe(true); // остальное золото — на месте
  });

  it('Т9-6б Ловит: конец Двора — вывеска, растяжка ★★★, сиденья и флажки на сетке есть', () => {
    const k = keys(33);
    expect(k.over).toEqual(expect.arrayContaining(['sign', 'sector', 'item-bunting']));
    expect(k.under).toContain('seats');
  });

  it('К91 вывеска с гербом — при эмблеме 10/10 И построенном табло (урок 22+), без табло — нет (068-Р91)', () => {
    // Ловит: вывеска только по эмблеме — у слабого ребёнка 10/10 приходит раньше табло, и вывеска висит над пустым местом.
    expect(keys(21).over).not.toContain('sign');
    expect(keys(22).over).toContain('sign');
    expect(keys(33).over).toContain('sign');
    expect(keys(22, { extras: { emblemN: 9 } }).over).not.toContain('sign');
  });

  it('Т9-6б Ловит: накладки ступени (угловые, флаги) лежат до золота, золото 2 и 8 — после; флажки на сетке — после золота забора; арка ниже флагов', () => {
    const o = keys(33).over;
    expect(o.indexOf('gold8')).toBeGreaterThan(o.indexOf('flags'));
    expect(o.indexOf('gold2')).toBeGreaterThan(o.indexOf('corner'));
    expect(o.indexOf('item-bunting')).toBeGreaterThan(o.indexOf('gold4'));
    expect(o.indexOf('arch')).toBeLessThan(o.indexOf('flags'));
    expect(o.indexOf('sector')).toBeGreaterThan(o.indexOf('gold8'));
  });

  it('Т9-6б край: эмблема 9 из 10 — вывески нет; урок 18 — растяжки нет; без сидений клуба — их слоя нет', () => {
    expect(keys(33, { extras: { emblemN: 9 } }).over).not.toContain('sign');
    expect(keys(18).over).not.toContain('sector');
    expect(keys(33, { bought: BOUGHT.filter((b) => b !== 'seats-club') }).under).not.toContain('seats');
  });

  it('Т9-6б край: сиденья клуба — скамейки «чаша»/«середина» по ступени на уроках 10–18, трибуна с 19, до 10 — нет', () => {
    const file = (cur: number) => {
      const i = full(cur);
      return sceneOf(i, homeView(i), 7).under.find((p) => p.key === 'seats')?.file;
    };
    expect(file(9)).toBeUndefined();
    expect(file(10)).toBe('art/home/seats-cup.webp');
    expect(file(15)).toBe('art/home/seats-mid.webp');
    expect(file(19)).toBe('art/home/seats-trib.webp');
  });

  // Команда на поле (Т7д, Р180). Ловит: игрок появился не с тем уроком / не на своём месте; контур показан не той группе или остался
  // после того, как все пришли; бутсы или форма вратаря не по покупкам и уроку; пропавший или лишний слой в сцене.
  const players = (cur: number, bought: string[] = []) => teamOf(cur, bought, 4).filter((p) => /^team-\d+$/.test(p.key));
  const isOutline = (f: string) => f.includes('team-o');

  it('К7 Ловит: день 1 — вратарь, двое пришедших (А, О — `players.json`) и белые контуры следующей пары (В, Л); контур — не игрок', () => {
    const t = teamOf(1, [], 0);
    expect(t[0]!.key).toBe('team-k');
    const rest = t.slice(1);
    expect(rest.filter((p) => !isOutline(p.file))).toHaveLength(2);
    expect(rest.filter((p) => isOutline(p.file))).toHaveLength(2);
  });

  it('К7 Ловит: игроки приходят группами по урокам `players.json` (1 — А и О, 3 — ещё двое, 6 — ещё двое, 10 — все восемь), контур — только следующей группе', () => {
    const count = (cur: number) => [players(cur).filter((p) => !isOutline(p.file)).length, players(cur).filter((p) => isOutline(p.file)).length];
    expect(count(1)).toEqual([2, 2]);
    expect(count(2)).toEqual([2, 2]);
    expect(count(3)).toEqual([4, 2]);
    expect(count(6)).toEqual([6, 2]);
    expect(count(9)).toEqual([6, 2]);
    expect(count(10)).toEqual([8, 0]);
    expect(count(33)).toEqual([8, 0]);
    expect([nextGroupFrom(1), nextGroupFrom(3), nextGroupFrom(6), nextGroupFrom(10)]).toEqual([3, 6, 10, null]);
  });

  it('К7 Ловит: «фото» газеты — без белого контура следующей группы', () => {
    expect(teamOf(1, [], 0, false)).toHaveLength(3);
    expect(teamOf(3, [], 1, false)).toHaveLength(5);
  });

  it('К7 Ловит: бутсы игроков — кеды до покупки, «дворовые» после, «коробка» главнее «дворовых»', () => {
    expect([feetOf([]), feetOf(['boots-yard']), feetOf(['boots-box']), feetOf(['boots-yard', 'boots-box'])]).toEqual(['s', 'b', 'x', 'x']);
    expect(players(11)[0]!.file).toMatch(/s\.webp$/);
    expect(players(11, ['boots-yard'])[0]!.file).toMatch(/b\.webp$/);
    expect(players(11, ['boots-box']).every((p) => p.file.endsWith('x.webp'))).toBe(true);
  });

  it('К7 Ловит: вратарь — базовый синий спрайт на любом уроке (цвет красится из wornLook.kit); ноги за ближней сеткой — со ступени 4', () => {
    expect(keeperFile(27, 3)).toBe('art/home/team-k.webp');
    expect(keeperFile(28, 3)).toBe('art/home/team-k.webp');
    expect(keeperFile(10, 4)).toBe('art/home/team-kn.webp');
    expect(keeperFile(33, 10)).toBe('art/home/team-kn.webp');
  });

  it('К7 Ловит: ступни стоят на своих местах кадра — вратарь (644, 770), передний ряд (А, О) на 800, задний (шестеро) на 728', () => {
    const t = teamOf(33, [], 10);
    const feet = (p: { y: number; h: number }) => Math.round(p.y + p.h - 4);
    expect(feet(t[0]!)).toBe(770);
    expect(Math.round(t[0]!.x + t[0]!.w / 2)).toBe(644);
    expect(t.slice(1).map((p) => feet(p)).sort()).toEqual([728, 728, 728, 728, 728, 728, 800, 800]);
    expect(new Set(t.map((p) => p.key)).size).toBe(t.length);
  });

  it('К7 Ловит: сцена Дома отдаёт команду по уроку и покупкам (слой не потерян)', () => {
    const i = { ...input(3, 0), bought: ['boots-yard'] };
    const s = sceneOf(i, homeView(i), 1);
    expect(s.team).toEqual(teamOf(3, ['boots-yard'], homeView(i).stadium.built));
    expect(s.team.length).toBeGreaterThan(1);
  });

  // Ловит: щит нарисован до дня 2 или не по числу частей эмблемы; части вылезли за 0…10; щит пропал из слоёв сцены.
  it('К7 Ловит: щит «Школы» — со дня 2 (урок 3), число частей — по эмблеме, край 0…10', () => {
    expect(shieldOf(1, 0)).toBeNull();
    expect(shieldOf(2, 5)).toBeNull();
    expect(shieldOf(3, 0)!.file).toBe('art/home/shield-0.webp');
    expect(shieldOf(10, 7)!.file).toBe('art/home/shield-7.webp');
    expect(shieldOf(33, 10)!.file).toBe('art/home/shield-10.webp');
    expect(shieldOf(33, 99)!.file).toBe('art/home/shield-10.webp');
    expect(shieldOf(33, -1)!.file).toBe('art/home/shield-0.webp');
    const i = { ...input(5, 0), extras: { emblemN: 4 } };
    expect(sceneOf(i, homeView(i), 1).over.find((p) => p.key === 'shield')!.file).toBe('art/home/shield-4.webp');
    const day1 = input(1, 0);
    expect(sceneOf(day1, homeView(day1), 1).over.some((p) => p.key === 'shield')).toBe(false);
  });

  it('К7: места рядов — без дырки под столб табло; семя даёт одно и то же', () => {
    expect(seatsOf([[10, 0, 100, 20]], 30)).toHaveLength(3);
    expect(seatsOf([[10, 0, 100, 20]], 30, [[40, 60]]).length).toBeLessThan(3);
    expect(rng(5)()).toBe(rng(5)());
  });

  it('К7: «ступень выросла» — только если прошлый показ был и ступеней стало больше; баннер — урок после порога, ворота не объявляем', () => {
    expect(stepGrew(null, 4)).toBe(false);
    expect(stepGrew(3, 3)).toBe(false);
    expect(stepGrew(3, 4)).toBe(true);
    expect(newStepId(19, cfg.steps)).toBe('stand');
    expect(newStepId(3, cfg.steps)).toBeNull();
    expect(newStepId(17, cfg.steps)).toBeNull();
    // К7 край (Р80, кадр Э2.91): возврат после паузы ≥ 5 дней — ступень не новая, баннера нет
    expect(newStepId(25, cfg.steps)).toBe('floodlight');
    expect(newStepId(25, cfg.steps, true)).toBeNull();
  });

  it('К7 край: надпись табло — «КУБОК» у пройденного Двора, «3:1» с анимацией гола, число и «+» сверх мест', () => {
    expect(tabloLine({ kind: 'fans', n: 11780, goal: false }, 22)).toBe('11\u00a0780');
    expect(tabloLine({ kind: 'over', n: 5580, goal: false }, 25)).toBe('+5\u00a0580');
    expect(tabloLine({ kind: 'over', n: 5580, goal: true }, 25)).toBe('3:1');
    expect(tabloLine({ kind: 'none', n: 0, goal: true }, 33)).toBe('КУБОК');
  });

  it('К7 витрина (063-Р61): выдуманный игрок на уроке 17 даёт тот же вход Дома, что сохранение кадра Э2.04 (home.mid)', () => {
    const fx = fixtures.find(([f]) => f === 'home.mid.json')![1];
    const s = fx.sections as never as { 'course:ru': never; day: never; wallet: never; stadium: never };
    const real = homeInputOf({ course: s['course:ru'], day: s.day, wallet: s.wallet, stadium: s.stadium }, facts, {}, fx.clock.day);
    const shown = previewInputOf(lessons.order, 17, fx.clock.day);
    for (const k of ['cur', 'day', 'matchesToday', 'played', 'stars', 'best', 'coins', 'fans', 'friendly', 'pause5'] as const) expect(shown[k], k).toEqual(real[k]);
  });

  it('К7 край: витрина не зависит от пакета целиком — порядок короче урока: текущий пуст, падения нет', () => {
    expect(previewInputOf(['a', 'b'], 17, '2026-11-18').cur).toBe(3);
  });
});

describe('имя соперника «двор на …» (067 Т21)', () => {
  it('Т21 rivalName: полный текст «двор на <улица>», пробел после «двор» неразрывный, остальные обычные', () => {
    // Ловит: подпись «бьёт двор на …» рвётся после «двор» (на узком кадре «двор» остаётся один в строке).
    const s = rivalName('Лесной');
    expect(s).toBe('двор\u00a0на Лесной');
    expect(s.split('\u00a0')).toHaveLength(2);
    expect(rivalName('Яблоневой')).toBe('двор\u00a0на Яблоневой');
  });
});

describe('закрытая реплика тренера (071 Т6, Р7)', () => {
  const text = ru.home.coach.day2;
  const empty = (): Seen => ({ news: '1.0.0', firsts: {} });

  it('К.1.5 coachLine: id — «coach-» и 8 знаков отпечатка текста, проходит проверку раздела `seen`; другой текст — другой id', () => {
    // Ловит: id не проходит `seenDef.check` (запись уйдёт в карантин) или все реплики пишутся в одну запись.
    const id = coachLineId(text);
    expect(id).toMatch(/^coach-[0-9a-f]{8}$/);
    expect(coachLineId(ru.home.coach.back)).not.toBe(id);
    expect(seenDef.check({ news: '1.0.0', firsts: { [id]: '2026-11-20' } })).toEqual([]);
  });

  it('К.1.5 Ловит: закрытая реплика всплывает после F5 — закрыли (патч) → сохранили → показ выключен; текст другой — показ', () => {
    const patch = closeCoachLine(empty(), text, '2026-11-20');
    expect(patch).not.toBeNull();
    const saved = patch!.seen;
    expect(coachLine(saved, text)).toBe(false);
    expect(coachLine(saved, ru.home.coach.day1)).toBe(true);
    expect(coachLine(empty(), text)).toBe(true);
  });

  it('К.1.5 край: старое сохранение без записи — показ; пустой текст — не показ; закрыта в тот же день — писать нечего', () => {
    expect(coachLine(empty(), text)).toBe(true);
    expect(coachLine(empty(), '')).toBe(false);
    expect(closeCoachLine(empty(), '', '2026-11-20')).toBeNull();
    const saved = closeCoachLine(empty(), text, '2026-11-20')!.seen;
    expect(closeCoachLine(saved, text, '2026-11-20')).toBeNull();
    expect(closeCoachLine(saved, text, '2026-11-21')!.seen.firsts[coachLineId(text)]).toBe('2026-11-21');
  });

  it('К.1.5 край: в `firsts` нет места — запись не пишется (закрытие только в памяти), старые отметки целы', () => {
    // Ловит: раздел выше предела (`check` отправит его в карантин) или стёртые чужие отметки.
    const full: Seen = { news: '1.0.0', firsts: Object.fromEntries(Array.from({ length: FIRSTS_MAX }, (_, k) => [`first-${k}`, '2026-11-01'])) };
    expect(closeCoachLine(full, text, '2026-11-20')).toBeNull();
  });

  it('К.1.5 «Капитан вернулся»: закрытая до начала паузы реплика показывается снова, закрытая после возвращения — нет', () => {
    // Ловит: реплика после паузы, закрытая в прошлый возврат, не показывается никогда.
    const back = ru.home.coach.back;
    const since = pauseFrom(new Date(2026, 10, 10, 12).getTime());
    expect(since).toBe('2026-11-10');
    const closedBefore = closeCoachLine(empty(), back, '2026-10-01')!.seen;
    expect(coachLine(closedBefore, back, since)).toBe(true);
    const closedAfter = closeCoachLine(empty(), back, '2026-11-17')!.seen;
    expect(coachLine(closedAfter, back, since)).toBe(false);
    expect(pauseFrom(null)).toBeNull();
  });

  it('К.1.5 Ловит: граница паузы — закрыта в день последнего матча (`closed = since`) считается прошлым возвратом, реплика показывается', () => {
    const back = ru.home.coach.back;
    const seen = closeCoachLine(empty(), back, '2026-11-10')!.seen;
    expect(coachLine(seen, back, '2026-11-10')).toBe(true);
    expect(coachLine(seen, back, '2026-11-09')).toBe(false);
  });

  it('К.1.5 id реплики — отпечаток текста, прежний до выноса `fnv1a`', () => {
    // Ловит: правка общего отпечатка меняет id — закрытые реплики в сохранениях всплывают заново.
    expect(coachLineId('Капитан')).toBe('coach-' + (3524964765).toString(16));
    expect(coachLineId('')).toBe('coach-811c9dc5');
  });
});

describe('совет тренера на Доме (071 Т6, Р13)', () => {
  const lesson = (n: number) => courseLessons.find((l) => l.n === n)!;
  const hard: { keys: Record<string, string> } = { keys: { а: '1'.repeat(40) + '0'.repeat(20), о: '1'.repeat(40) + '0'.repeat(15) } };

  it('К.1.5 Ловит: совет шлёт на закрытую Базу — урок 3 (свежие В и Л), трудные А и О, База закрыта: совет по свежим клавишам урока, не по трудным', () => {
    const got = tipText(hard, emptyForm(), lesson(3), false);
    expect(got).toBe(fill(ru.home.coach.tipLesson, { keys: '«в» и «л»' }));
    expect(got).not.toContain('Баз');
    expect(got).not.toContain('«а» и «о»');
  });

  it('К.1.5 Г.33: трудные клавиши раздела `coach` и открытая База — совет с отсылкой к Минуте, клавиши — из раздела, а не «Ы и Ж»', () => {
    // Ловит: совет — постоянная строка «Ы и Ж…» (Г.33).
    const got = tipText(hard, emptyForm(), lesson(6), true);
    expect(got).toBe(fill(ru.home.coach.tip, { keys: '«а» и «о»' }));
    expect(got).toContain('Минута тренера');
  });

  it('К.1.5 край: трудных нет — по свежим клавишам урока даже при открытой Базе; урока нет — пустая строка', () => {
    expect(tipText(emptyCoach(), emptyForm(), lesson(6), true)).toContain('свежие клавиши урока');
    expect(tipText(emptyCoach(), emptyForm(), null, true)).toBe('');
  });
});

describe('Моменты 12, 16, 20: окна Дома, 9 призраков и живая растяжка', () => {
  const mk = (cur: number, fans: number): HomeInput => ({ cur, day: 5, matchesToday: 1, played: 20, stars: {}, best: 0, coins: 0, fans, bought: [], friendly: false, round: null, end: false, region: false, pause5: false, extras: {} });

  it('К13 Момент 12: window-* в isDecorFile и порог первого окна 2 000 болельщиков с ровным шагом', () => {
    // Ловит: флажки окон не перекрашиваются в цвет клуба; первое окно появляется при 1 болельщике; провал порогов до 9-го урока.
    expect(isDecorFile('art/home/window-0.webp')).toBe(true);
    expect(isDecorFile('art/home/window-12.webp')).toBe(true);
    expect(homeSpriteKind('art/home/window-0.webp')).toBe('decor');
    const winKeys = (fans: number) => sceneOf(mk(10, fans), homeView(mk(10, fans)), 7).over.map((p) => p.key).filter((k) => k.startsWith('win'));
    expect(winKeys(0)).toEqual([]);
    expect(winKeys(1999)).toEqual([]);
    expect(winKeys(2000)).toEqual(['win0']);
    expect(winKeys(4500)).toEqual(['win0', 'win3']);
    expect(winKeys(7000)).toEqual(['win0', 'win3', 'win4']);
    expect(winKeys(22000)).toHaveLength(9);
  });

  it('К13 Момент 16: все 9 призраков built = 0..8 имеют компактные зоны hits[] и рамку crop', () => {
    // Ловит: пропавшие зоны наведения у разметки/скамеек/сеток, сдвиг индексов 6..9 вместо 5..8, перекрытие центра газона у разметки.
    const paired = new Set([0, 1, 2, 3, 7]);
    for (let n = 0; n <= 8; n++) {
      const hits = stepHitsOf(n);
      const crop = stepCropOf(n);
      expect(hits.length, `built=${n}`).toBe(paired.has(n) ? 2 : 1);
      expect(crop, `crop built=${n}`).not.toBeNull();
      for (const [x0, y0, x1, y1] of hits) {
        expect(x1).toBeGreaterThan(x0);
        expect(y1).toBeGreaterThan(y0);
      }
    }
    expect(stepHitsOf(9)).toEqual([]);
    expect(stepCropOf(9)).toBeNull();
    // у разметки (n=1) центр газона x=960 не перекрыт зонами hits (свободный ход мыши к «На матч»)
    for (const [x0, , x1] of stepHitsOf(1)) expect(960 < x0 || 960 > x1).toBe(true);
  });

  it('К13 Момент 20: живая надпись растяжки подставляет город и клуб игрока', () => {
    // Ловит: зашитый в текст чужой город вместо города/названия текущего клуба.
    expect(bannerText('Тверь', 'Прогресс')).toBe('Тверь болеет за «Прогресс»!');
    expect(bannerText('Барнаул', 'Заря')).toBe('Барнаул болеет за «Заря»!');
    expect(bannerText('Тверь', 'Прогресс', true)).toBe('Тверь болеет');
    expect(bannerText('', 'Заря')).toBe('Вперёд, «Заря»!');
    expect(bannerText('', '')).toBe('');
  });
});
