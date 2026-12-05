/**
 * Вид Пути клуба во Дворе (067 Т10, design §4): что показать, чего не показывать. Чистая функция: урок и «открыт ли Район» приходят снаружи.
 * Камера = выбор = Двор (054-Р1, П-З1); Район — силуэт «Район строится» (067-Р12, П-З3); выше — туман, кубок мира виден (ТЗ-1.3).
 */
import { LEAGUES, leagueIndex, shiftLeague, type League } from '../nav';

export const YARD_LESSONS = 32;

export interface PathInput {
  /** Номер текущего урока Двора, 33 и выше — Двор пройден. */
  cur: number;
  /** Район открыт: Двор пройден и ворота открыты (в этапе Э1 бывает только в кадре стенда). */
  regionOpen: boolean;
}

/** Состояние деления шкалы: «здесь», «следующее», туман, кубок мира. */
export type DotKind = 'here' | 'next' | 'far' | 'world';

export interface PathDot {
  league: League;
  kind: DotKind;
  /** Двор пройден — галочка (Э7.184). */
  done: boolean;
}

/** Подсказка у деления при наведении мыши (Э7.186): ключ и число — строку собирает экран из i18n. */
export type PathTip = { kind: 'lessons'; n: number } | { kind: 'gate'; open: boolean } | { kind: 'after'; prev: League };

export interface PathView {
  /** Камера и выбор — всегда Двор. */
  level: 'yard';
  done: boolean;
  /** Урок для строки «урок N из 32»; на пройденном Дворе — 32. */
  lesson: number;
  of: number;
  gate: 'building' | 'open';
  scale: PathDot[];
}

export function pathView(i: PathInput): PathView {
  const done = i.cur > YARD_LESSONS;
  const scale = LEAGUES.map((league): PathDot => ({
    league,
    kind: league === 'yard' ? 'here' : league === 'district' ? 'next' : league === 'world' ? 'world' : 'far',
    done: league === 'yard' && done,
  }));
  return { level: 'yard', done, lesson: Math.min(i.cur, YARD_LESSONS), of: YARD_LESSONS, gate: done && i.regionOpen ? 'open' : 'building', scale };
}

export interface PathWheel {
  /** Сумма импульсов текущего жеста и время последнего; `spent` — порог уже дал шаг, хвост жеста холостой. */
  sum: number;
  at: number;
  spent: boolean;
}

export interface PathWheelStep {
  state: PathWheel;
  dir: -1 | 1 | null;
}

/** Трекпад копит импульсы до порога; новый жест отделён паузой, поэтому его хвост не пролетает лиги (054 §3). */
export function pathWheel(prev: PathWheel | null, deltaY: number, now: number): PathWheelStep {
  const fresh = prev === null || now - prev.at > 180 || Math.sign(prev.sum) !== Math.sign(deltaY);
  const state: PathWheel = fresh ? { sum: deltaY, at: now, spent: false } : { ...prev, sum: prev.sum + deltaY, at: now };
  if (state.spent || Math.abs(state.sum) < 40) return { state, dir: null };
  return { state: { ...state, spent: true }, dir: state.sum > 0 ? 1 : -1 };
}

export type PathZoomInput = { t: 'step'; dir: -1 | 1 } | { t: 'select'; league: League };

/** Камера Пути клуба: колёсико/← → — соседний уровень, щелчок — названный; за краем шкалы и повторный щелчок — без изменения (054-Р3, Э7 П1–П3). */
export function pathZoom(level: League, input: PathZoomInput): League {
  return input.t === 'select' ? input.league : (shiftLeague(level, input.dir) ?? level);
}

/** Что сказать о делении при наведении: Район — «через N уроков» (или «открыт»/«строится» на пройденном Дворе), дальше — «откроется после …», Двор — ничего. */
export function pathTip(v: PathView, league: League): PathTip | null {
  if (league === 'yard') return null;
  if (league === 'district') return v.done ? { kind: 'gate', open: v.gate === 'open' } : { kind: 'lessons', n: v.of + 1 - v.lesson };
  return { kind: 'after', prev: LEAGUES[leagueIndex(league) - 1]! };
}
