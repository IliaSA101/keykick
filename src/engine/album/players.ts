/**
 * Карточки игроков (067 Т13, ТЗ-5.11, 5.12, 2.10; 076-Р3; кадры Э2К.25, 44): 8 пальцев-игроков в порядке клавиатуры +
 * нижняя плашка больших пальцев (Пробел, `form.fingers.th`), у каждого ранг, полоса тренированности и число.
 * Урок прихода и открытые клавиши пальца выводятся динамически из пакета курса (`pack.stages`) и раскладки (`keymap[layout]`).
 * Чистая функция: ни хранилища, ни часов. Ранг не падает (`form.max`): если точность окна ниже порога своего ранга —
 * полоса пустая, пометка «ранг не падает». До `minPresses` нажатий окна числа нет — «набор N/300».
 */
import cfg from '../../content/match.json';
import team from '../../content/players.json';
import type { CoachKeys } from '../coach/section';
import { windowPermille, type FormState } from '../form/rank';
import { findChar, isLetter, shiftFor, type Keymap, type Layout } from '../typing/keymap';
import { keymap as defaultKeymap } from '../typing/layouts';

/** Значок открытой клавиши в зоне пальца (буква, знак или служебная `ShiftLeft`/`ShiftRight`). */
export interface PlayerKeyBadge {
  /** Символ в нижнем регистре (или знак) либо код служебной клавиши (`ShiftLeft`, `ShiftRight`). */
  id: string;
  /** Короткая подпись в кружке/пилюле (`а`, `п`, `;`, `Shift`). */
  label: string;
  /** Личная точность клавиши из `coach.keys`, % (одна десятичная); `null` — нет данных или служебная/небуквенная клавиша. */
  acc: number | null;
  /** Число нажатий в окне `coach.keys` (0 для небуквенных и ненабранных). */
  presses: number;
  /** Служебная клавиша (`ShiftLeft` / `ShiftRight`): без записи в `coach.keys`. */
  service: boolean;
}

/** Общие поля ранга и полосы тренированности (8 полевых пальцев и большие пальцы Пробела). */
export interface FingerProgress {
  /** Ранг 0…4 (юниор … звезда). */
  rank: number;
  /** Точность окна, %, одна десятичная; `null` — окно короче `minPresses` («набор»). */
  acc: number | null;
  /** Нажатий в окне и размер окна: «набор N/300». */
  n: number;
  window: number;
  /** Полоса: доля 0…1 между порогом своего ранга и следующего; у звезды — 1; без числа — 0. */
  fill: number;
  /** Порог следующего ранга, %; у звезды — `null`. */
  next: number | null;
  /** Что держит переход к следующему рангу (Момент 10): точность, набор 300 нажатий, подтверждающий матч или высший ранг. */
  gate: 'acc' | 'presses' | 'confirm' | 'top';
  /** Сколько подтверждающих матчей осталось при `gate === 'confirm'`; иначе 0. */
  confirmLeft: number;
  /** Точность ниже порога своего ранга: ранг остаётся (ТЗ-2.10). */
  kept: boolean;
}

export interface PlayerCard extends FingerProgress {
  finger: string;
  /** Основная (домашняя или первая открытая) клавиша пальца в текущей раскладке. */
  key: string;
  /** Открытые к уроку `cur` клавиши пальца (кружки/пилюли, вкл. `ShiftLeft`/`ShiftRight` для мизинцев). */
  keys: PlayerKeyBadge[];
  /** Название позиции из `match.json` («Левый мизинец»). */
  pos: string;
  /** Номер вырезки игрока (1…8). */
  fig: number;
  /** Урок прихода. */
  from: number;
  /** Игрок уже пришёл (`cur ≥ from`); пока нет — карточка «придёт с урока N». */
  here: boolean;
}

/** Нижняя командная плашка больших пальцев (Пробел, `form.fingers.th`, 076-Р3). */
export interface ThumbCard extends FingerProgress {
  finger: 'th';
  key: ' ';
}

/** Минимум данных пакета, нужный для расчёта урока прихода и открытых клавиш по ступеням. */
export interface PlayersPackSource {
  order: readonly string[];
  stages: readonly { n: number; newKeys: string }[];
  lessons: Readonly<Record<string, { stage: number }>>;
}

/** Параметры динамического расчёта карточек по курсу, раскладке и точности клавиш `coach`. */
export interface PlayersViewOpts {
  layout?: Layout;
  pack?: PlayersPackSource | null;
  coach?: CoachKeys | null;
  map?: Keymap;
}

/** Игрок списка (`players.json`) — единственный источник «кто и когда приходит» для Дома, Раздевалки и Мини-футбола (071 Т9, 071-Р80). */
export type Mate = (typeof team.team)[number];

/** Все игроки списка в порядке клавиатуры (Ф Ы В А | О Л Д Ж). */
export const SQUAD: readonly Mate[] = team.team;

/** Домашняя физическая клавиша каждого из 8 полевых пальцев (одна и та же для `jcuken-win`, `qwerty-win` и др.). */
const HOME_CODES: Readonly<Record<string, string>> = {
  lp: 'KeyA',
  lr: 'KeyS',
  lm: 'KeyD',
  li: 'KeyF',
  ri: 'KeyJ',
  rm: 'KeyK',
  rr: 'KeyL',
  rp: 'Semicolon',
};

const DEFAULT_LAYOUT: Layout = 'jcuken-win';

/** Название позиции пальца из `match.json` («Левый мизинец»); чужой палец — он сам. */
export const fingerName = (finger: string): string => cfg.squad.find((s) => s.finger === finger)?.name ?? finger;

/** Игроки, пришедшие к уроку `cur` (`cur ≥ from`), в порядке клавиатуры. */
export const arrivedAt = (cur: number): Mate[] => SQUAD.filter((p) => p.from <= cur);

/** Урок, с которого приходит следующая группа; все пришли — `null`. */
export const nextArrivalFrom = (cur: number): number | null => SQUAD.reduce<number | null>((m, p) => (p.from > cur && (m === null || p.from < m) ? p.from : m), null);

/** Следующая группа: игроки, которые придут с ближайшего урока после `cur`; пусто — все пришли. */
export const nextArrivals = (cur: number): Mate[] => {
  const next = nextArrivalFrom(cur);
  return next === null ? [] : SQUAD.filter((p) => p.from === next);
};

const RANKS = cfg.form.ranks;
const MAX_RANK = RANKS.length;
const pct1 = (x: number): number => Math.round(x * 1000) / 10;

/** Порог ранга `r`, доля: у юниора 0, дальше — `ranks[r − 1]`. */
const lo = (r: number): number => (r === 0 ? 0 : RANKS[r - 1]!);

function fingerProgress(form: FormState, finger: string): FingerProgress {
  const f = form.fingers[finger];
  const w = f?.w ?? '';
  const rank = f?.max ?? 0;
  const have = w.length >= cfg.form.minPresses;
  const acc = have ? Array.from(w).filter((b) => b === '1').length / w.length : null;
  const hi = rank >= MAX_RANK ? 1 : RANKS[rank]!;
  const needsFull = rank >= cfg.form.fullWindowFrom;
  const candN = f?.cand.n ?? 0;
  let gate: FingerProgress['gate'] = rank >= MAX_RANK ? 'top' : 'acc';
  let confirmLeft = 0;
  let fill = acc === null ? 0 : rank >= MAX_RANK ? 1 : Math.max(0, Math.min(1, (acc - lo(rank)) / (hi - lo(rank))));
  if (rank < MAX_RANK && needsFull && acc !== null && acc >= hi) {
    if (w.length < cfg.form.window) {
      gate = 'presses';
      fill = Math.max(0, Math.min(1, w.length / cfg.form.window));
    } else if (candN > 0 && candN < cfg.form.confirm) {
      gate = 'confirm';
      confirmLeft = cfg.form.confirm - candN;
    }
  }
  return {
    rank,
    acc: acc === null ? null : pct1(acc),
    n: w.length,
    window: cfg.form.window,
    fill,
    next: rank >= MAX_RANK ? null : pct1(hi),
    gate,
    confirmLeft,
    kept: acc !== null && acc < lo(rank),
  };
}

function badgeOf(id: string, label: string, service: boolean, coach: CoachKeys | null | undefined): PlayerKeyBadge {
  const w = !service && coach ? (coach.keys[id.toLowerCase()] ?? '') : '';
  const pm = windowPermille(w);
  return { id, label, acc: pm === null ? null : pm / 10, presses: w.length, service };
}

interface RawBadge {
  id: string;
  label: string;
  service: boolean;
}

function unpackStages(pack: PlayersPackSource, layout: Layout, map: Keymap, cur: number) {
  const firstLesson = new Map<number, number>();
  pack.order.forEach((id, i) => {
    const st = pack.lessons[id]?.stage;
    if (st !== undefined && !firstLesson.has(st)) firstLesson.set(st, i + 1);
  });
  const fromBy = new Map<string, number>();
  const firstKeyBy = new Map<string, string>();
  const openedBy = new Map<string, RawBadge[]>();

  const add = (finger: string, id: string, label: string, service: boolean, at: number): void => {
    const prev = fromBy.get(finger);
    if (prev === undefined || at < prev) fromBy.set(finger, at);
    if (!service && !firstKeyBy.has(finger)) firstKeyBy.set(finger, id);
    if (at <= cur) {
      const list = openedBy.get(finger) ?? [];
      if (!list.some((b) => b.id === id)) {
        list.push({ id, label, service });
        openedBy.set(finger, list);
      }
    }
  };

  for (const st of [...pack.stages].sort((a, b) => a.n - b.n)) {
    const at = firstLesson.get(st.n);
    if (at === undefined) continue;
    for (const ch of [...st.newKeys]) {
      const hit = findChar(map, layout, ch);
      if (!hit) continue;
      if (hit.key.finger !== 'th') {
        const id = isLetter(ch) ? ch.toLowerCase() : ch;
        add(hit.key.finger, id, id, false, at);
      }
      if (hit.shift) {
        const code = shiftFor(hit.key.finger);
        const sk = map.byCode.get(code);
        if (sk) add(sk.finger, code, sk.label, true, at);
      }
    }
  }
  return { fromBy, firstKeyBy, openedBy };
}

export function playersView(form: FormState, cur: number, opts?: PlayersViewOpts): PlayerCard[] {
  const layout = opts?.layout ?? DEFAULT_LAYOUT;
  const map = opts?.map ?? defaultKeymap;
  const coach = opts?.coach;
  const packInfo = opts?.pack ? unpackStages(opts.pack, layout, map, cur) : null;

  return team.team.map((p) => {
    const homeCode = HOME_CODES[p.finger];
    const homeKey = (homeCode ? map.byCode.get(homeCode)?.chars?.[layout]?.[0] : undefined) ?? p.key;
    const from = packInfo?.fromBy.get(p.finger) ?? p.from;
    const key = packInfo?.firstKeyBy.get(p.finger) ?? homeKey;
    const here = cur >= from;
    const keys = packInfo
      ? (packInfo.openedBy.get(p.finger) ?? []).map((b) => badgeOf(b.id, b.label, b.service, coach))
      : here
        ? [badgeOf(homeKey, homeKey, false, coach)]
        : [];
    return {
      finger: p.finger,
      key,
      keys,
      pos: fingerName(p.finger),
      fig: p.fig,
      from,
      here,
      ...fingerProgress(form, p.finger),
    };
  });
}

/** Командная плашка больших пальцев (Пробел, `form.fingers.th`, 076-Р3): те же пороги и окно 300 нажатий. */
export function thumbsView(form: FormState): ThumbCard {
  return { finger: 'th', key: ' ', ...fingerProgress(form, 'th') };
}

/** Ветка тултипа клавиши на карточке игрока или плашке Пробела (чистые данные без Vue и i18n). */
export type PlayerKeyTip =
  | { kind: 'keyAcc'; key: { id: string; label: string }; acc: number; n: number; w: number }
  | { kind: 'keyFingerAcc'; key: { id: string; label: string }; acc: number }
  | { kind: 'keyEmpty'; key: { id: string; label: string } };

/** Выбор ветки тултипа клавиши: личная точность (`keyAcc`) → точность пальца (`keyFingerAcc`) → нет нажатий (`keyEmpty`). */
export function playerKeyTip(
  card: Pick<FingerProgress, 'acc' | 'n' | 'window'>,
  badge: Pick<PlayerKeyBadge, 'id' | 'label' | 'acc' | 'presses'>,
): PlayerKeyTip {
  const key = { id: badge.id, label: badge.label };
  if (badge.acc !== null) return { kind: 'keyAcc', key, acc: badge.acc, n: badge.presses, w: card.window };
  if (card.acc !== null) return { kind: 'keyFingerAcc', key, acc: card.acc };
  return { kind: 'keyEmpty', key };
}

/** Лестница рангов для шапки окна: порог «с N %» каждой ступени, юниор — «до N %», `fullWindow` — требуется окно 300 нажатий (Момент 10). */
export const rankLadder = (): Array<{ rank: number; from: number; to: number; fullWindow: boolean; window: number }> =>
  Array.from({ length: MAX_RANK + 1 }, (_, r) => ({
    rank: r,
    from: pct1(lo(r)),
    to: r >= MAX_RANK ? 100 : pct1(RANKS[r]!),
    fullWindow: r > cfg.form.fullWindowFrom,
    window: cfg.form.window,
  }));
