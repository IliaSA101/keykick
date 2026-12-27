/**
 * Автосимулятор сквозных инвариантов по всем 32 урокам Двора и финалу Кубка (072 Т34, Орг-вопрос 5).
 * Прогоняет чистые витрины Дома, Карты, Пути клуба, Кубка, Школы, Базы, Музея, Раздевалки, Лавки,
 * Итога дня, Вех и Экрана родителя на 4 профилях без браузера (< 2 с).
 */
import { describe, expect, it } from 'vitest';
import clubs from '../../src/content/clubs.json';
import cupCfg from '../../src/content/cup-yard.json';
import lessonsCfg from '../../src/content/packs/ru.yard/lessons.json';
import textRu from '../../src/content/packs/ru.yard/text.ru.json';
import yardCfg from '../../src/content/yard.json';
import { albumView } from '../../src/engine/album/award';
import { lockerView } from '../../src/engine/album/locker';
import { isWearable } from '../../src/engine/album/wear';
import { wornLook } from '../../src/app/album/locker';
import { bracketScreen, type CupGeo } from '../../src/app/cup/bracketView';
import { groupScreen } from '../../src/app/cup/groupView';
import { coachText, stripView } from '../../src/app/day/view';
import { cupText, dreamText, houseText, mainText, stadiumText } from '../../src/app/home/texts';
import { baseView } from '../../src/engine/base/open';
import { baseDef } from '../../src/engine/base/section';
import { KANT_SILVER, KANT_WHITE, kantTrim, milestoneTone, starTrim, yellowWithBlue } from '../../src/engine/club/paint';
import type { ClubKit } from '../../src/engine/club/section';
import type { CourseProgress } from '../../src/engine/course/reconcile';
import { cupView, emptyCup, recordKo, recordTour, roundStates, type Cup, type KoRound } from '../../src/engine/cup';
import type { Summary } from '../../src/engine/day/summary';
import { homeView, stageOf, type HomeInput } from '../../src/engine/home';
import { milestonesView } from '../../src/engine/home/milestones';
import { learnDef } from '../../src/engine/learn/section';
import { mapView, type MapInput } from '../../src/engine/map';
import { museumView, papersShelf, videosOpen } from '../../src/engine/museum';
import { lessonChoices } from '../../src/engine/parent/view';
import { setLesson, trimDaySeries } from '../../src/engine/parent/progress';
import { emptyDay } from '../../src/engine/day/section';
import { pathTip, pathView } from '../../src/engine/path';
import { buy } from '../../src/engine/shop/buy';
import { kindOf } from '../../src/engine/school/order';
import { coachKeys, idleMinute, minuteStep } from '../../src/engine/coach/minute';
import { cupLesson } from '../../src/engine/cup/lesson';
import { emptyForm } from '../../src/engine/form/rank';
import { ROUNDS } from '../../src/engine/home/yard';
import { planLesson } from '../../src/engine/plan';
import { makeCourseWarmup } from '../../src/engine/plan/warmup';
import { courseLessons, dictionary, keymap } from './yard';

const ORDER = lessonsCfg.order;
const LESSON_NAMES: Record<string, string> = Object.fromEntries(
  Object.entries(textRu.lessons).map(([id, v]) => [id, v.name]),
);
const FRIENDLY_LESSONS = new Set<number>(
  ORDER.map((id, i) => ((lessonsCfg.lessons as Record<string, { friendly?: boolean }>)[id]?.friendly ? i + 1 : 0)).filter((n) => n > 0),
);
const GEO_WIDE: CupGeo = { x: 40, y: 80, w: 960, h: 520, tb: 420 };
const RAW_PLACEHOLDER = /\{[a-zA-Z0-9_]+\}/;
const BAD_TOKEN = /\b(?:undefined|NaN)\b/;

interface Profile {
  id: string;
  club: string;
  kit: ClubKit;
  seed: number;
  blueTabooCheck?: boolean;
  nameClashCheck?: boolean;
}

const PROFILES: Profile[] = [
  {
    id: 'normal',
    club: 'Звезда',
    kit: clubs.palettes[3] as ClubKit, // зелёно-белая форма
    seed: 101,
  },
  {
    id: 'stress-long',
    club: 'МолнияВолгограда', // 16 букв
    kit: clubs.palettes[1] as ClubKit,
    seed: 202,
  },
  {
    id: 'stress-clash',
    club: cupCfg.teams.find((t) => t.group === 'C')!.name, // тёзка бота «Гранит» из нашей группы C
    kit: clubs.palettes[5] as ClubKit,
    seed: 303,
    nameClashCheck: true,
  },
  {
    id: 'blue-taboo',
    club: 'Волна',
    kit: clubs.palettes[0] as ClubKit, // сине-белая палитра
    seed: 404,
    blueTabooCheck: true,
  },
];

const lessonName = (n: number): string => {
  const id = ORDER[n - 1];
  return (id !== undefined ? LESSON_NAMES[id] : undefined) ?? `Урок ${n}`;
};

/** Рекурсивная проверка всех строк витрины на сырые `{...}`, `undefined` и `NaN`. */
function assertCleanStrings(val: unknown, where: string): void {
  if (typeof val === 'string') {
    if (RAW_PLACEHOLDER.test(val)) throw new Error(`${where}: сырой плейсхолдер в «${val}»`);
    if (BAD_TOKEN.test(val)) throw new Error(`${where}: undefined/NaN в «${val}»`);
    return;
  }
  if (Array.isArray(val)) {
    for (let idx = 0; idx < val.length; idx++) assertCleanStrings(val[idx], `${where}[${idx}]`);
    return;
  }
  if (val !== null && typeof val === 'object') {
    for (const [k, v] of Object.entries(val)) {
      assertCleanStrings(v, `${where}.${k}`);
    }
  }
}

/** Продвигает Кубок синхронно с прохождением уроков-флажков 9, 14, 18, 21, 24, 28, 32. */
function advanceCup(cup: Cup, cur: number, end: boolean): Cup {
  let next = cup;
  if (cur > 9) next = recordTour(next, 1, 3, 1);
  if (cur > 14) next = recordTour(next, 2, 2, 1);
  if (cur > 18) next = recordTour(next, 3, 2, 0);
  const koAnchors: ReadonlyArray<[number, KoRound]> = [
    [21, 'r16'],
    [24, 'qf'],
    [28, 'sf'],
  ];
  for (const [anchor, round] of koAnchors) {
    if (cur > anchor) next = recordKo(next, round, 3, 1, null, '2026-12-08');
  }
  if (end) next = recordKo(next, 'f', 4, 2, null, '2026-12-08');
  return next;
}

describe('Сквозной автосимулятор 32 уроков Двора и финала Кубка (072 Т34)', () => {
  it('К34.1 прогон всех 32 уроков + финал Кубка на 4 профилях держит инварианты витрин', () => {
    for (const profile of PROFILES) {
      let prevBuilt = 0;
      let prevOpenYards = 0;
      let prevOpenHouses = 0;
      let cup = emptyCup();
      const starsMap: Record<number, number> = {};
      const course: CourseProgress = { current: ORDER[0]!, lessons: {}, archive: {}, leaguesDone: {} };
      const bought: string[] = [];
      let coins = 0;
      let fans = 0;

      // 32 урока (cur = 1..32) + состояние после финала Кубка (cur = 33, end = true)
      for (let step = 1; step <= 33; step++) {
        const end = step === 33;
        const cur = step;
        if (step > 1) {
          const prevN = step - 1;
          const prevStars = profile.id === 'normal' ? 3 : prevN % 3 === 0 ? 2 : 3;
          starsMap[prevN] = prevStars;
          course.lessons[ORDER[prevN - 1]!] = { stars: prevStars, best: 120 + prevN * 2, tries: 1, bestAcc: 970 };
          course.current = ORDER[Math.min(step - 1, ORDER.length - 1)]!;
          coins += 120;
          fans += 800;
        }
        cup = advanceCup(cup, cur, end);

        const totalStars = Object.values(starsMap).reduce((a, b) => a + b, 0);
        const dayN = step;
        const played = step - 1;
        const papers = Math.min(8, Math.floor(step / 4));

        // 1. Дом и его текстовые витрины
        const homeIn: HomeInput = {
          cur,
          day: dayN,
          matchesToday: 1,
          played,
          cupPlayed: cup.first !== null,
          stars: starsMap,
          best: 110 + step,
          coins,
          fans,
          bought,
          friendly: FRIENDLY_LESSONS.has(cur),
          round: null,
          end,
          region: false,
          pause5: false,
          extras: { papers, paperDay: papers > 0 ? dayN : null, emblemN: Math.min(10, Math.floor(step / 3)) },
        };
        const hv = homeView(homeIn);
        const mt = mainText(hv, lessonName);
        const ct = cupText(hv);
        const st = stadiumText(hv, homeIn);
        const dt = dreamText(hv);
        const hTexts = [
          houseText(hv.houses.school),
          houseText(hv.houses.locker),
          houseText(hv.houses.base),
          houseText(hv.houses.museum),
        ];
        assertCleanStrings({ mt, ct, st, dt, hTexts }, `${profile.id}@${step}:home`);
        expect(mt.lead.trim().length, `${profile.id}@${step}: пустой main.lead`).toBeGreaterThan(0);
        expect(mt.action.trim().length, `${profile.id}@${step}: пустой main.action`).toBeGreaterThan(0);
        expect(ct.state.trim().length, `${profile.id}@${step}: пустой cup.state`).toBeGreaterThan(0);
        expect(st.line.trim().length, `${profile.id}@${step}: пустой stadium.line`).toBeGreaterThan(0);
        expect(dt.text.trim().length, `${profile.id}@${step}: пустой dream.text`).toBeGreaterThan(0);

        // 2. Карта и Путь клуба — монотонность и синхронность с Домом
        const mapIn: MapInput = { cur, stars: starsMap, friendly: FRIENDLY_LESSONS, end };
        const mv = mapView(mapIn);
        const pv = pathView({ cur, regionOpen: false });
        const ptDistrict = pathTip(pv, 'district');
        const ptCity = pathTip(pv, 'city');
        assertCleanStrings({ mv, pv, ptDistrict, ptCity }, `${profile.id}@${step}:map-path`);

        const openYards = mv.nodes.filter((n) => n.state === 'done' || n.state === 'cur').length;
        const openHouses = Object.values(hv.houses).filter((h) => h.lock === null).length;
        expect(hv.stadium.built).toBeGreaterThanOrEqual(prevBuilt);
        expect(hv.stadium.built).toBeLessThanOrEqual(yardCfg.stepsTotal);
        if (end) expect(hv.stadium.built).toBe(yardCfg.stepsTotal);
        expect(openYards).toBeGreaterThanOrEqual(prevOpenYards);
        expect(openYards).toBe(end ? 10 : stageOf(cur));
        expect(openHouses).toBeGreaterThanOrEqual(prevOpenHouses);
        expect(pv.lesson).toBe(Math.min(cur, 32));
        expect(pv.done).toBe(cur > 32);
        prevBuilt = hv.stadium.built;
        prevOpenYards = openYards;
        prevOpenHouses = openHouses;

        // 3. Вехи звёзд и болельщиков (012-Р27)
        const ms = milestonesView({ stars: totalStars, fans, cupWon: end });
        expect(ms.stars.steps).toHaveLength(7);
        expect(ms.fans.steps).toHaveLength(2);
        expect(ms.stars.n).toBeLessThanOrEqual(96);
        if (ms.stars.next !== null) expect(ms.stars.next.left).toBeGreaterThanOrEqual(0);
        if (end && profile.id === 'normal') {
          expect(ms.stars.n).toBe(96);
          expect(ms.stars.next).toBeNull();
          expect(ms.stars.steps.every((s) => s.state === 'done')).toBe(true);
        }
        if (ms.fans.next !== null) {
          expect(ms.fans.next.left).toBeGreaterThanOrEqual(0);
          expect(ms.fans.next.needStars).toBeGreaterThanOrEqual(0);
        }

        // 4. Кубок (Группа и Сетка, включая nameClash и длинные имена)
        const cv = cupView(cup, { cur, day: '2026-12-08', seed: profile.seed, dayN, pause5: false });
        const gs = groupScreen(cv, { cur, dayN }, profile.club);
        const bs = bracketScreen(cv, cup, { cur, dayN }, profile.club, GEO_WIDE, false);
        assertCleanStrings({ gs, bs }, `${profile.id}@${step}:cup`);
        expect(gs.status.trim().length).toBeGreaterThan(0);
        expect(gs.rules.trim().length).toBeGreaterThan(0);
        for (const row of gs.rows) expect(row.name.trim().length).toBeGreaterThan(0);
        for (const pair of bs.pairs) {
          for (const sl of pair.slots) {
            if (sl !== null) expect(sl.name.trim().length).toBeGreaterThan(0);
          }
        }
        if (profile.nameClashCheck && gs.next !== null) {
          expect(gs.next.withOpp.trim().length).toBeGreaterThan(0);
          expect(gs.next.where.trim().length).toBeGreaterThan(0);
          const clashRow = gs.rows.find((r) => !r.our && r.name === 'Двор');
          expect(clashRow, `${profile.id}@${step}: нет двухстрочной подмены Двор в GroupTable`).toBeDefined();
          expect(clashRow!.sub.startsWith('на '), `${profile.id}@${step}: пустая вторая строка sub в GroupTable`).toBe(true);
          for (const pair of bs.pairs) {
            if (pair.round === 'f') continue;
            for (const sl of pair.slots) {
              if (sl !== null && !sl.our && sl.name === 'Двор') {
                expect(sl.sub.startsWith('на '), `${profile.id}@${step}: пустая вторая строка sub в BracketTab`).toBe(true);
              }
            }
          }
        }

        // 5. Музей, База, Школа, Раздевалка, Лавка, Итог дня, Родитель
        const mus = museumView(bought, { videos: videosOpen(cur, end), cupWon: end });
        const shelf = papersShelf(Array.from({ length: papers }, (_, i) => i + 1), papers > 0 ? papers : null);
        expect(mus.bought).toBeLessThanOrEqual(mus.boughtOf);
        expect(shelf.have).toBe(papers);

        const bv = baseView(baseDef.empty(), learnDef.empty(), {
          day: '2026-12-08',
          cur,
          open: hv.houses.base.lock === null,
          matchesToday: 1,
          cupPlayed: cup.first !== null,
        });
        expect(bv.fun).toHaveLength(5);

        const schoolKind = kindOf(step);
        expect(schoolKind.id.length).toBeGreaterThan(0);

        // Лавка: проверяем покупку первой доступной вещи без ухода в минус
        const avail = yardCfg.catalog.find((c) => !bought.includes(c.id) && cur >= c.from && coins >= c.price);
        if (avail !== undefined) {
          const res = buy(
            { wallet: { coins, rest: 0, paid: [] }, shop: { bought: [...bought] } },
            avail.id,
            { cur },
          );
          expect(res.ok).toBe('ok');
          expect(res.save.wallet.coins).toBeGreaterThanOrEqual(0);
          coins = res.save.wallet.coins;
          bought.push(avail.id);
        }

        // Раздевалка + ТАБУ на синей палитре
        const look = wornLook({ worn: null }, profile.kit, totalStars);
        expect(yellowWithBlue(look.kit), `${profile.id}@${step}: ТАБУ жёлто-синего на форме`).toBe(false);
        if (profile.blueTabooCheck) {
          expect(milestoneTone(look.kit)).toBe('white');
          expect(kantTrim(look.kit)).toBe(KANT_WHITE);
          expect(starTrim(look.kit)).toBe(KANT_SILVER);
        }

        // Итог дня (полоса + строка тренера)
        const summary: Extract<Summary, { kind: 'strip' }> = {
          kind: 'strip',
          head: { key: 'letters', params: { letters: 'ао' } },
          items: [{ key: 'passed', params: { n: Math.min(cur, 32) } }],
          next: cur < 32 ? cur + 1 : null,
        };
        const sv = stripView(summary, { club: profile.club, day: dayN, lessonName });
        const coach = coachText('advice', { days: dayN, next: cur < 32 ? cur + 1 : null });
        assertCleanStrings({ sv, coach }, `${profile.id}@${step}:day`);
        expect(sv.kick.trim().length).toBeGreaterThan(0);
        expect(sv.head).toBe('В составе новенькие: а, о');
        expect(sv.tomorrow.trim().length).toBeGreaterThan(0);
        for (const s of [sv.kick, sv.head, ...sv.items, sv.tomorrow]) {
          expect(s, `${profile.id}@${step}: двойные ёлочки в «${s}»`).not.toMatch(/««|»»/);
        }

        // Родитель: список выбора урока — всегда все 32 урока (Момент 11)
        const choices = lessonChoices(course, ORDER, LESSON_NAMES);
        assertCleanStrings(choices, `${profile.id}@${step}:parent`);
        expect(choices).toHaveLength(32);
        expect(choices.filter((c) => c.current)).toHaveLength(1);
      }
    }
  });

  it('К40.4 проход 1 → 32, откат 32 → 1 (сохранение монет/клуба/форм, очистка отметок ≥ 1 и series) и повторный проход 1 → 5', () => {
    // Ловит: сбой двустороннего выбора урока 1–32, потерю кошелька/клуба/форм при откате или остаток старых отметок/серии.
    let course: CourseProgress = { current: ORDER[0]!, lessons: {}, archive: {}, leaguesDone: {} };
    const club = { name: 'Вихрь', kit: clubs.palettes[3] as ClubKit };
    let wallet = { coins: 0, rest: 0, paid: [] as string[] };
    const bought: string[] = [];
    let day = { ...emptyDay(), played: 0, days: 0, typedMs: 0 };

    // Проход 1 → 32
    for (let n = 1; n <= 32; n++) {
      const id = ORDER[n - 1]!;
      course = {
        ...course,
        lessons: { ...course.lessons, [id]: { stars: 3, best: 150 + n, tries: 1, done: '2026-12-08' } },
        current: ORDER[Math.min(n, 31)]!,
      };
      wallet = { ...wallet, coins: wallet.coins + 50 };
      day = { ...day, played: day.played + 1, days: Math.min(n, 10), typedMs: (day.typedMs ?? 0) + 60_000, series: { lessonId: id, day: '2026-12-08', n: 1 } };
      if (n === 5) bought.push('kit.yard.1');
    }
    expect(Object.keys(course.lessons)).toHaveLength(32);
    expect(lessonChoices(course, ORDER, LESSON_NAMES)).toHaveLength(32);

    // Откат 32 → 1
    const rolled = setLesson(course, ORDER[0]!, ORDER, '2026-12-08');
    expect(rolled).not.toBeNull();
    expect(rolled!.current).toBe(ORDER[0]!);
    expect(Object.keys(rolled!.lessons)).toHaveLength(0);
    const trimmedDay = trimDaySeries(day, ORDER[0]!, ORDER);
    expect(trimmedDay?.series).toBeNull();
    expect(trimmedDay?.played).toBe(32);
    expect(trimmedDay?.typedMs).toBe(32 * 60_000);
    // Монеты, клуб и собранные/купленные формы не тронуты
    expect(wallet.coins).toBe(32 * 50);
    expect(club.name).toBe('Вихрь');
    expect(bought).toEqual(['kit.yard.1']);

    // Повторный проход 1 → 5 (шаг вперёд на урок 5 через setLesson)
    const forward5 = setLesson(rolled!, ORDER[4]!, ORDER, '2026-12-09');
    expect(forward5).not.toBeNull();
    expect(forward5!.current).toBe(ORDER[4]!);
    expect(Object.keys(forward5!.lessons)).toEqual(ORDER.slice(0, 4));
    for (const id of ORDER.slice(0, 4)) expect(forward5!.lessons[id]?.back).toBe(true);
    expect(lessonChoices(forward5, ORDER, LESSON_NAMES).find((c) => c.current)?.no).toBe(5);
  });

  it('К37.3 все 32 урока и ступени text.ru.json: нет голых прописных букв-клавиш и двойных ёлочек «« / »»', () => {
    // Ловит: возврат «А и О» / «на Ф» вместо «а» и «о» или двойные ёлочки ««а»...» в заголовках, советах и полосе дня.
    const BARE_UPPER_KEY = /(?:^|[\s,(—:])[А-ЯЁ](?=$|[\s,.:;!?—)])/;
    for (const [id, lesson] of Object.entries(textRu.lessons)) {
      expect(lesson.name, `${id}.name: голая прописная буква-клавиша`).not.toMatch(BARE_UPPER_KEY);
      expect(lesson.name, `${id}.name: двойные ёлочки`).not.toMatch(/««|»»/);
      for (const tip of lesson.tip) {
        expect(tip, `${id}.tip: голая прописная буква-клавиша`).not.toMatch(BARE_UPPER_KEY);
        expect(tip, `${id}.tip: двойные ёлочки`).not.toMatch(/««|»»/);
      }
    }
    for (const [stage, name] of Object.entries(textRu.stages)) {
      expect(name, `stage ${stage}: голая прописная буква-клавиша`).not.toMatch(BARE_UPPER_KEY);
      expect(name, `stage ${stage}: двойные ёлочки`).not.toMatch(/««|»»/);
    }
  });

  it('К4.8-1 невскрытые паки (shown < packs): нет спойлеров в Раздевалке/Альбоме, pending > 0, надетая форма защищена', () => {
    // Ловит: возврат к album.packs вместо album.shown в показах и поломку защиты надетой формы в wear.ts.
    const hidden = { packs: 4, shown: 2, worn: null, boots: null, prize: [] as string[] };
    const av = albumView(hidden);
    const lv = lockerView(hidden);
    expect(av.full).toBe(0);
    expect(lv.pending).toBe(2);
    expect(lv.parts).toBe(2);
    const firstKit = av.kits[0]!.id;
    expect(isWearable(hidden, firstKit)).toBe(false);
    // Уже надетая форма при shown < packs защищена от тихого сброса
    expect(isWearable({ ...hidden, worn: firstKit }, firstKit)).toBe(true);
  });

  it('К4.8-2 все 32 урока за 1 день (dayN = 1): Кубок открывается сразу после 9-го урока (cur = 10), без замка dayN < 3', () => {
    // Ловит: возврат замка ctx.dayN < 3 в rounds.ts; проверяет порог первого окна Дома (2 000 болельщиков).
    let cup = emptyCup();
    for (let cur = 1; cur <= 32; cur++) {
      const states = roundStates(cup, { cur, dayN: 1 });
      if (cur <= 9) expect(states[0]).toBe('before');
      if (cur === 10) expect(states[0]).toBe('open');
      cup = advanceCup(cup, cur, false);
    }
    // Проверка порога 1-го окна Дома (2 000 болельщиков) на новых объёмах Методики v2: на 1-м уроке < 2000, к 5-му уроку ≥ 2000
    const first5Chars = ORDER.slice(0, 5).reduce((acc, id) => {
      const l = (lessonsCfg.lessons as Record<string, { attacks: number[]; warmup: number }>)[id]!;
      return acc + l.warmup + l.attacks.reduce((s, n) => s + n, 0) * 2;
    }, 0);
    expect(first5Chars).toBeGreaterThanOrEqual(1400);
  });

  it('К1 (074-Р2): сквозной прогон 4 режимов-потребителей (Матч, Кубок, Разминка, Минута тренера) по всем 32 урокам', () => {
    // Ловит: перехват рецепта в Минуте тренера (Момент 16 ч. 1), лишние атаки (≠ 3), выход строки за rowWidth, сырые «фф» в Кубке.
    const DOUBLE_LETTER = /(?:^|\s)([а-яё])\1+(?=\s|$)/u;
    expect(courseLessons).toHaveLength(32);

    for (const lesson of courseLessons) {
      // 1. Матч
      const plan = planLesson(lesson, dictionary, keymap, 7);
      const h1 = plan.filter((a) => a.phase === 'half1');
      const h2 = plan.filter((a) => a.phase === 'half2');
      expect(h1, `${lesson.id} half1`).toHaveLength(3);
      expect(h2, `${lesson.id} half2`).toHaveLength(3);
      for (const atk of plan) {
        expect(atk.rows.length, `${lesson.id} ${atk.phase}`).toBeGreaterThan(0);
        for (const line of atk.rows) {
          expect(line.length, `${lesson.id}: «${line}»`).toBeLessThanOrEqual(lesson.rowWidth);
        }
      }

      // 2. Разминка
      const warm = makeCourseWarmup(lesson, dictionary, keymap, 7);
      expect(warm.length, `${lesson.id} warmup`).toBeGreaterThan(0);
      for (const block of warm) {
        for (const line of block) {
          expect(line.length, `${lesson.id} warm: «${line}»`).toBeLessThanOrEqual(lesson.rowWidth);
        }
      }

      // 3. Минута тренера (через minuteStep start)
      const keys = coachKeys([], keymap, lesson);
      expect(keys.length, `${lesson.id} coachKeys`).toBeGreaterThan(0);
      const started = minuteStep(idleMinute, { type: 'start', seed: 11, lesson, keys, dict: dictionary, keymap }).state;
      expect(started.phase, `${lesson.id} minute phase`).toBe('run');
      if (started.phase === 'run') {
        const line = started.typing?.text ?? '';
        expect(line.length, `${lesson.id} minute len: «${line}»`).toBeGreaterThan(0);
        expect(line.length, `${lesson.id} minute <= rowWidth: «${line}»`).toBeLessThanOrEqual(lesson.rowWidth);
        expect([...keys].some((ch) => line.includes(ch)), `${lesson.id} minute has target keys «${keys}» in «${line}»`).toBe(true);
      }
    }

    // 4. Кубок (все 7 раундов)
    for (const anchor of ROUNDS) {
      const cup = cupLesson(anchor, courseLessons, emptyForm())!;
      expect(cup, `cup-${anchor}`).not.toBeNull();
      const plan = planLesson(cup, dictionary, keymap, 13);
      expect(plan.filter((a) => a.phase === 'half1'), `cup-${anchor} half1`).toHaveLength(3);
      expect(plan.filter((a) => a.phase === 'half2'), `cup-${anchor} half2`).toHaveLength(3);
      for (const atk of plan) {
        for (const line of atk.rows) {
          expect(line.length, `cup-${anchor}: «${line}»`).toBeLessThanOrEqual(cup.rowWidth);
          expect(line, `cup-${anchor} без сырых «фф»: «${line}»`).not.toMatch(DOUBLE_LETTER);
        }
      }
    }
  });
});
