/**
 * Эффекты движка → что делает экран (065 Т9, ТЗ-11.24 звук): звук по имени, возглас над воротами, вспышка счёта, пенальти.
 * Чистая функция: звук играет экран, «Без звука» гасит всё (`mute`). Пенальти и итог доводит до маршрута Т10.
 */
import type { Effect } from '../../engine/match';
import { MATCH_SFX } from '../sound/match';

/** Файлы звука — из общего входа `app/sound`; у клавиши и промаха файла нет, играет синтез. */
export const SFX = MATCH_SFX;

export interface Shown {
  /** Возглас над воротами: `goal` — «ГОЛ!», `save`, `concede`, `warm` — «В сетку!»; нет — ничего. */
  shout: 'goal' | 'save' | 'concede' | 'warm' | null;
  /** Чей счёт подпрыгивает на табло. */
  bump: 'us' | 'rival' | null;
  /** Файлы звука по порядку. */
  sounds: string[];
  /** Пора показать пенальти (Т10). */
  penalty: boolean;
  /** Реальная забитая строка атаки в честном регистре (без .toUpperCase(), 072 Т39 Момент 4) для веера букв-«снарядов». */
  goalText: string | null;
  /** Предыдущий счёт наших до гола — для кроссфейда цифры счёта на табло (Э1.М5). */
  prevScore: number | null;
}

/** Одна буква-«снаряд» веера гола (Э1.06 / Э1.М5): положение в области 740×160, кегль, поворот, прозрачность и шаг каскада. */
export interface GoalLetter {
  ch: string;
  x: number;
  y: number;
  size: number;
  rot: number;
  opacity: number;
  stagger: number;
}

export const quiet = (): Shown => ({ shout: null, bump: null, sounds: [], penalty: false, goalText: null, prevScore: null });

/** Сбросить активный гол при первом нажатии следующей строки (072 Т39 Момент 4). */
export function clearGoal(s: Shown): Shown {
  return s.shout === 'goal' || s.bump === 'us' ? quiet() : s;
}

/** Раскладка веера реальных букв забитой строки по эталону `Э1.06` (`tools/mock-mk1/extra.mjs`) в честном регистре (без `.toUpperCase()`). */
export function goalLetters(text: string): GoalLetter[] {
  const chars = [...text].filter((ch) => ch !== ' ');
  if (chars.length === 0) return [];
  const denom = Math.max(1, chars.length - 1);
  const ex = 490;
  const ey = 62;
  return chars.map((ch, i) => {
    const p = 0.06 + (((i * 7) % chars.length) / chars.length) * 0.86;
    const sx = 110 + (i / denom) * 520;
    const sy = 150;
    return {
      ch,
      x: Math.round(sx + (ex - sx) * p + Math.sin(i * 1.7) * 14),
      y: Math.round(sy + (ey - sy) * p - Math.sin(p * Math.PI) * 14),
      size: Math.round(34 * (1 - 0.55 * p)),
      rot: ((i * 37) % 50) - 25,
      opacity: Number((1 - 0.55 * p).toFixed(2)),
      stagger: i % 6,
    };
  });
}

/** `warmupEnd` — в этом шаге закончилась разминка (удар по пустым воротам, «В сетку!»); `mute` — звук выключен. */
export function shownOf(
  effects: readonly Effect[],
  opts: { warmupEnd?: boolean; mute?: boolean; goalText?: string | null; prevScore?: number | null } = {},
): Shown {
  const out = quiet();
  if (opts.warmupEnd === true) out.shout = 'warm';
  for (const e of effects) {
    if (e.kind === 'goal') {
      out.shout = e.side === 'me' ? 'goal' : 'concede';
      out.bump = e.side === 'me' ? 'us' : 'rival';
      if (e.side === 'me') {
        out.goalText = opts.goalText ?? null;
        out.prevScore = opts.prevScore ?? null;
      }
    } else if (e.kind === 'sound') {
      if (e.sound === 'save') out.shout = 'save';
      const file = SFX[e.sound];
      if (file !== undefined && opts.mute !== true) out.sounds.push(file);
    } else if (e.kind === 'penalty') out.penalty = true;
  }
  return out;
}
