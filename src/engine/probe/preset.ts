/**
 * Постановка прогресса для проверки в канале /next/ (069 design §2, 069-Р4): вход формы → данные разделов игрока.
 * Чистая функция: порядок уроков, сегодняшний день и время приходят снаружи (ни `Date.now`, ни случайности).
 * Кубок собирается только функциями раздела (`recordTour`, `recordKo`, `claimPack`): состояние всегда достижимо игрой.
 * Паки и призовые формы Кубка — кассой и `awardRound`, как в свистке. Остальные разделы игрока остаются пустыми, клуб — свой (запись — `transfer.setSections`).
 */
import yard from '../../content/yard.json';
import { markShownTo } from '../album/award';
import { PACKS_YARD } from '../album/order';
import { albumDef, type Album } from '../album/section';
import { awardRound, cupMilestones, emptyCup, recordKo, recordTour } from '../cup';
import type { Cup, RoundKey } from '../cup';
import { emptyStadium } from '../home/section';
import type { AlbumPurse } from '../rewards/cash';
import { setGrade } from '../school/level';
import { addPart, medalOf } from '../school/medal';
import { KINDS, kindOf } from '../school/order';
import { emptySchool, type School, type Tour as SchoolTour } from '../school/section';
import type { Task } from '../school/tasks';
import { emptyStory, markComicShown, markPaperShown, markVideosShown, openVideos, releasePapers, releasedPapers, type Story } from '../story';

/** Состояние Кубка по последнему выигранному: `sf` — полуфинал выигран, впереди финал. */
export const CUP_STATES = ['none', 'tour1', 'group', 'r16', 'qf', 'sf', 'final-lost', 'title'] as const;
export type CupState = (typeof CUP_STATES)[number];

/** Режим показа сюжета при входе в Дом (Момент 4, 13.12). */
export const STORY_MODES = ['by-lesson', 'replay', 'silent'] as const;
export type StoryMode = (typeof STORY_MODES)[number];

/** Потолок нумерованных туров «Школы» в пульте проверки (9 видов × 2 тура). */
export const SCHOOL_TOURS_MAX = 18;

/** 9 механик «Школы» по порядку туров (для фильтра инспектора задач). */
export const PROBE_MECHANICS = KINDS.filter((k) => k.answers.length > 0);

export type ProbeArtFilter = 'all' | 'webp' | 'svg' | 'none';

export interface ProbeTaskFilter {
  grade: number | null;
  /** `'all'` или id одной из 9 механик (`PROBE_MECHANICS`). */
  mechanic: string;
  art: ProbeArtFilter;
  query: string;
}

export interface ProbeInput {
  /** 1…`order.length + 1`; последнее значение — Двор пройден: текущий остаётся последним уроком, пройдены все. */
  lesson: number;
  /** Звёзды за каждый пройденный урок. */
  stars: 0 | 1 | 2 | 3;
  coins: number;
  fans: number;
  /** Игровой день ≥ 1. */
  day: number;
  /** Матчей, доигранных сегодня (ритм дня, «пальцы устали»). */
  todayN: number;
  cup: CupState;
  /** Купить вещи каталога Двора, открытые к этому уроку. */
  bought: boolean;
  /** Сюжет при входе в Дом: `by-lesson` (по умолчанию), `replay`, `silent`. */
  story?: StoryMode;
  /** Класс игрока 1…8 или `null` (Момент 7). */
  grade?: number | null;
  /** Пройденных туров «Школы» (0…18, по умолчанию 0 — без наград задним числом). */
  schoolTours?: number;
}

export interface ProbeCtx {
  /** Id уроков курса по порядку (`yardLessons().order`). */
  order: readonly string[];
  /** День `ГГГГ-ММ-ДД` за `ago` суток до сегодняшнего (`dayAgo(0)` — сегодня): календарь и часы — снаружи. */
  dayAgo: (ago: number) => string;
  /** Часы, мс. */
  now: number;
}

/** Образец дня для урока — как в принятых кадрах (0,55 игрового дня на урок). */
export const defaultDay = (lesson: number): number => Math.max(1, Math.round(lesson * 0.55));

/** Естественный темп курса (Момент 4, 13.12): на 1-м уроке без Кубка — 0/0; ~18 монет и ~700 болельщиков за пройденный урок + вклад матчей Кубка. */
export function defaultCounters(lesson: number, cup: CupState, totalLessons = 32): { coins: number; fans: number } {
  const all = Math.max(1, Math.trunc(totalLessons));
  const passed = clamp(lesson, 1, all + 1) - 1;
  const cupMatches = TOURS_WON[cup] + KO_WON[cup] + (cup === 'final-lost' ? 1 : 0);
  if (passed === 0 && cupMatches === 0) return { coins: 0, fans: 0 };
  return {
    coins: passed * 18 + cupMatches * 10,
    fans: passed * 700 + cupMatches * 500,
  };
}

/** Живая сумма звёзд за пройденные уроки и максимум курса (`totalLessons * 3`, без жёсткой константы в шаблоне). */
export function totalStars(lesson: number, stars: number, totalLessons: number): { earned: number; max: number; passed: number } {
  const all = Math.max(0, Math.trunc(totalLessons));
  const passed = Math.min(all, Math.max(0, Math.trunc(lesson) - 1));
  const per = clamp(stars, 0, 3);
  return { earned: passed * per, max: all * 3, passed };
}

/** Раздел `story` по выбранному режиму показа при входе в Дом (Момент 4, 13.12). */
export function storyAt(mode: StoryMode, lesson: number, cup: Cup, day: number): Story {
  if (mode === 'replay') return emptyStory();
  const milestones = cupMilestones(cup);
  const atStart = lesson <= 1 && !milestones.first && !milestones.group && !milestones.semi && milestones.final === null;
  if (mode === 'by-lesson' && atStart) return emptyStory();
  let story = releasePapers(emptyStory(), { cur: lesson, cup: milestones, day });
  for (const n of releasedPapers(story)) story = markPaperShown(story, n);
  story = markComicShown(story, 'intro', 0);
  if (milestones.group) story = markComicShown(story, 'group', day);
  if (milestones.final === 'gold') story = markComicShown(story, 'final', day);
  if (milestones.final === 'silver') story = markComicShown(story, 'silver', day);
  story = markVideosShown(story, openVideos(lesson, milestones.final === 'gold'), day);
  return story;
}

/** Целое в границах; не число — нижняя граница. */
const clamp = (n: number, lo: number, hi: number): number => (Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.trunc(n))) : lo);

const WIN = [2, 1] as const;
const DRAW = [1, 1] as const;
/** Сколько туров группы и раундов плей-офф выиграно в каждом состоянии. */
const TOURS_WON: Record<CupState, number> = { none: 0, tour1: 1, group: 3, r16: 3, qf: 3, sf: 3, 'final-lost': 3, title: 3 };
const KO_WON: Record<CupState, number> = { none: 0, tour1: 0, group: 0, r16: 1, qf: 2, sf: 3, 'final-lost': 3, title: 4 };
const KO = ['r16', 'qf', 'sf', 'f'] as const;

/**
 * Разделы `cup` и `album` состояния `state`: те же вызовы, что делает свисток матча Кубка (`recordTour` / `recordKo`, затем `awardRound` —
 * пак в кассу и призовые формы, как в `finishCup`), раунд за раундом. Показ паков пройден: игрок видел их на итоге.
 */
export function cupSectionsAt(state: CupState, today: string): { cup: Cup; album: Album; matches: number } {
  let cup = emptyCup();
  let purse: AlbumPurse = { wallet: { coins: 0, rest: 0, paid: [] }, school: emptySchool(), stadium: emptyStadium(), album: albumDef.empty() };
  const scores = [WIN, DRAW, DRAW];
  let matches = 0;
  const award = (round: RoundKey): void => {
    const a = awardRound(purse, cup, round);
    purse = a.purse;
    cup = a.cup;
    matches++;
  };
  for (let t = 1; t <= TOURS_WON[state]; t++) {
    cup = recordTour(cup, t, scores[t - 1]![0], scores[t - 1]![1]);
    award(`g${t}` as RoundKey);
  }
  for (let i = 0; i < KO_WON[state]; i++) {
    cup = recordKo(cup, KO[i]!, WIN[0], WIN[1], null, today);
    award(KO[i]!);
  }
  if (state === 'final-lost') {
    cup = recordKo(cup, 'f', 1, 2, null, today);
    award('f');
  }
  return { cup, album: markShownTo(purse.album, purse.album.packs), matches };
}

/** Раздел `cup` состояния `state` (см. `cupSectionsAt`). */
export const cupAt = (state: CupState, today: string): Cup => cupSectionsAt(state, today).cup;

/** Раздел `school` при `toursCount` пройденных турах (0…18): виды через `kindOf`, медали через `medalOf`, эмблема через `addPart`, `knower = medalTasks`. */
export function schoolAt(toursCount: number, grade: number | null, day: number, dayAgo: (ago: number) => string): School {
  const base = grade === null ? emptySchool() : setGrade(emptySchool(), grade);
  const count = clamp(toursCount, 0, SCHOOL_TOURS_MAX);
  if (count === 0) return base;
  const tours: SchoolTour[] = [];
  let emblem = 0;
  let knower = 0;
  for (let n = 1; n <= count; n++) {
    const def = kindOf(n);
    const first = def.size;
    const medal = medalOf(def.size, first);
    emblem = addPart(emblem, def.id, medal).mask;
    knower += first;
    const tourDay = dayAgo(Math.max(0, Math.round((day - 1) * (1 - n / (count + 1)))));
    tours.push({ n, kind: def.id, medal, first, day: tourDay });
  }
  return { ...base, knower, tours, emblem };
}

/** Вид иллюстрации задачи (условие `figure` или картинки вариантов ответа): растр `.webp`, схема SVG или без картинки. */
export function taskArtKind(task: Task): 'webp' | 'svg' | 'none' {
  const pics: string[] = [];
  if (task.figure) pics.push(task.figure);
  if (task.answer.kind === 'pictures' || (task.answer.kind === 'choice' && task.answer.pictures)) {
    pics.push(...(task.answer.pictures ?? []));
  }
  if (pics.some((p) => p.endsWith('.webp'))) return 'webp';
  if (pics.some((p) => p.startsWith('<svg'))) return 'svg';
  return 'none';
}

/** Фильтрация банка задач инспектора: класс, одна из 9 механик «Школы», иллюстрация и поиск по `id` или тексту условия. */
export function filterProbeTasks(tasks: readonly Task[], filter: ProbeTaskFilter): Task[] {
  const mech = filter.mechanic === 'all' ? null : PROBE_MECHANICS.find((k) => k.id === filter.mechanic) ?? null;
  const q = filter.query.trim().toLowerCase();
  return tasks.filter((task) => {
    if (filter.grade !== null && task.grade !== filter.grade) return false;
    if (mech !== null && !mech.answers.includes(task.answer.kind)) return false;
    if (filter.art !== 'all' && taskArtKind(task) !== filter.art) return false;
    if (q !== '' && !task.id.toLowerCase().includes(q) && !task.text.toLowerCase().includes(q)) return false;
    return true;
  });
}

/** Данные разделов `course:ru`, `wallet`, `day`, `stadium`, `cup`, `album` (паки и формы Кубка), `shop` для постановки (имена разделов — как в реестре сборки). */
export function presetPatch(input: ProbeInput, ctx: ProbeCtx): Record<string, unknown> {
  const all = ctx.order.length;
  const lesson = clamp(input.lesson, 1, all + 1);
  const stars = clamp(input.stars, 0, 3);
  const day = clamp(input.day, 1, 9999);
  const todayN = clamp(input.todayN, 0, 99);
  const schoolTours = clamp(input.schoolTours ?? 0, 0, SCHOOL_TOURS_MAX);
  const lessons: Record<string, unknown> = {};
  for (let n = 1; n < lesson; n++) {
    lessons[ctx.order[n - 1]!] = { stars, best: 0, tries: 1, done: ctx.dayAgo(Math.max(0, Math.round((day - 1) * (1 - n / lesson)))), fails: 0 };
  }
  const sections = cupSectionsAt(input.cup, ctx.dayAgo(0));
  // Паки за пройденные уроки курса (`lesson - 1`) плюс паки выигранных раундов Кубка (076 Т4a, Момент 3 п. 2); показ пройден (`markShownTo`).
  const lessonPacks = lesson - 1;
  const totalPacks = Math.min(PACKS_YARD, sections.album.packs + lessonPacks);
  const album = lessonPacks > 0
    ? markShownTo(
        {
          ...sections.album,
          packs: totalPacks,
          sources: [...ctx.order.slice(0, lessonPacks).map((id) => `lesson:${id}`), ...(sections.album.sources ?? [])].slice(0, totalPacks),
        },
        totalPacks,
      )
    : sections.album;
  // матчей сыграно: сегодняшние, по 1,5 на пройденный урок и каждый матч Кубка (образец — `club-model.mjs`); день без матчей не бывает — `played ≥ days`
  const seen = Math.max(todayN, Math.round((lesson - 1) * 1.5) + sections.matches);
  const played = seen > 0 ? Math.max(seen, day) : 0;
  return {
    'course:ru': { current: ctx.order[Math.min(lesson, all) - 1], lessons, archive: {}, leaguesDone: {} },
    wallet: { coins: clamp(input.coins, 0, 999_999), rest: 0, paid: [] },
    day: {
      played,
      // игровой день — `days` при `today` = сегодня (`gameDay`, образец кадров `states.mjs`): иначе Дом показал бы день на 1 больше; матчей нет — игры ещё не было
      days: played > 0 ? day : 0,
      today: played > 0 ? ctx.dayAgo(0) : null,
      todayN,
      last: played > 0 ? ctx.now - 3600e3 : null,
      typedMs: 0,
      todayMs: 0,
      msDay: null,
      warmFrom: 0,
      acc: {},
      series: null,
    },
    stadium: { fans: clamp(input.fans, 0, 9_999_999), goals: 0 },
    cup: sections.cup,
    album,
    shop: { bought: input.bought ? yard.catalog.filter((c) => c.from <= lesson).map((c) => c.id) : [] },
    story: storyAt(input.story ?? 'by-lesson', lesson, sections.cup, played > 0 ? day : 0),
    ...(input.grade === undefined && schoolTours === 0 ? {} : { school: schoolAt(schoolTours, input.grade ?? null, day, ctx.dayAgo) }),
  };
}
