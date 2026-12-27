/**
 * Раздел `stadium` (065-Р9, Р26): болельщики и голы клуба (ТЗ-1.13, 3.13). Болельщиков растит только касса
 * (`engine/rewards/cash.ts`, награда `match-fans`, страж С1); счётчики не убывают. Чистые функции: часов и хранилища нет.
 * `goldSeen` (074 Т3, Момент 13, `М13`) — сколько золотых ступеней Дом уже отпраздновал волной «Стадион засиял!»; поле
 * необязательное, без смены `v`: у старых профилей его нет, и `goldWaveOf` заполняет его без ложного праздника.
 */
import { badCounters, isRecord, type SectionDef } from '../save/section';

export interface Stadium {
  /** Болельщики за все матчи лиги: 1 болельщик = 1 верное нажатие (ТЗ-3.13). */
  fans: number;
  /** Голы клуба за все доигранные матчи (с пенальти). */
  goals: number;
  /** Сколько золотых ступеней уже показано волной `М13`; нет поля — ещё не считали (старый профиль). */
  goldSeen?: number;
}

export const emptyStadium = (): Stadium => ({ fans: 0, goals: 0 });

/** Голы матча: `n` забитых; отрицательное и дробное не считаем. */
export const addGoals = (s: Stadium, n: number): Stadium => ({ ...s, goals: s.goals + Math.max(0, Math.floor(n)) });

/**
 * Волна позолоты `М13` на входе Дома: `play` — есть новые золотые ступени сверх отпразднованных; `seen` — что записать.
 * Поля нет (старый профиль) или стенд кадров (`still`) — запоминаем текущее число без праздника.
 */
export function goldWaveOf(seen: number | undefined, golds: number, still: boolean): { play: boolean; seen: number } {
  const now = Math.max(0, Math.floor(Number.isFinite(golds) ? golds : 0));
  if (seen === undefined || still) return { play: false, seen: now };
  return { play: now > seen, seen: now };
}

export const stadiumDef: SectionDef<Stadium> = {
  name: 'stadium',
  v: 1,
  empty: emptyStadium,
  up: {},
  check(d) {
    if (!isRecord(d)) return ['shape'];
    const bad = badCounters(d, ['fans', 'goals']);
    const g = d.goldSeen;
    if (g !== undefined && !(typeof g === 'number' && Number.isInteger(g) && g >= 0 && g <= 10)) bad.push('goldSeen');
    return bad;
  },
};
