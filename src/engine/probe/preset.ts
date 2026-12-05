/**
 * Постановка прогресса для проверки в канале /next/ (069 design §2, 069-Р4): вход формы → данные разделов игрока.
 * Чистая функция: порядок уроков, сегодняшний день и время приходят снаружи (ни `Date.now`, ни случайности).
 * Кубок собирается только функциями раздела (`recordTour`, `recordKo`, `claimPack`): состояние всегда достижимо игрой.
 * Паки и призовые формы Кубка — кассой и `awardRound`, как в свистке. Остальные разделы игрока остаются пустыми, клуб — свой (запись — `transfer.setSections`).
 */
import yard from '../../content/yard.json';
import { markShownTo } from '../album/award';
import { albumDef, type Album } from '../album/section';
import { awardRound, emptyCup, recordKo, recordTour } from '../cup';
import type { Cup, RoundKey } from '../cup';
import { emptyStadium } from '../home/section';
import type { AlbumPurse } from '../rewards/cash';
import { emptySchool } from '../school/section';

/** Состояние Кубка по последнему выигранному: `sf` — полуфинал выигран, впереди финал. */
export const CUP_STATES = ['none', 'tour1', 'group', 'r16', 'qf', 'sf', 'final-lost', 'title'] as const;
export type CupState = (typeof CUP_STATES)[number];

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

/** Данные разделов `course:ru`, `wallet`, `day`, `stadium`, `cup`, `album` (паки и формы Кубка), `shop` для постановки (имена разделов — как в реестре сборки). */
export function presetPatch(input: ProbeInput, ctx: ProbeCtx): Record<string, unknown> {
  const all = ctx.order.length;
  const lesson = clamp(input.lesson, 1, all + 1);
  const stars = clamp(input.stars, 0, 3);
  const day = clamp(input.day, 1, 9999);
  const todayN = clamp(input.todayN, 0, 99);
  const lessons: Record<string, unknown> = {};
  for (let n = 1; n < lesson; n++) {
    lessons[ctx.order[n - 1]!] = { stars, best: 0, tries: 1, done: ctx.dayAgo(Math.max(0, Math.round((day - 1) * (1 - n / lesson)))), fails: 0 };
  }
  const sections = cupSectionsAt(input.cup, ctx.dayAgo(0));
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
    album: sections.album,
    shop: { bought: input.bought ? yard.catalog.filter((c) => c.from <= lesson).map((c) => c.id) : [] },
  };
}
