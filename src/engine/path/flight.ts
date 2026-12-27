/**
 * Перелёт флага клуба и мягкое приглушение ярлыков между уровнями Пути клуба (072 Т41, Момент 8):
 * чистая математика без DOM и часов. Единый 580-мс перелёт между всеми 6 лигами синхронно с зумом слоёв,
 * перехват на лету из текущей промежуточной точки, плавное включение/выключение glow на Страна–Мир.
 */
import mapCfg from '../../content/map-yard.json';
import type { League } from '../nav';
import { clamp, smooth } from './enter';

export type FlagPt = readonly [number, number];

export const FLIGHT_MS = 580;

/** Точки флага клуба на всех 6 уровнях в долях кадра (Двор — `map-yard.json`, 2–6 — принятый `marks.mjs`). */
export const LEVEL_FLAG_AT: Record<League, FlagPt> = {
  yard: [mapCfg.clubAt[0] ?? 0, mapCfg.clubAt[1] ?? 0],
  district: [0.765, 0.49],
  city: [0.805, 300 / 1072 + 0.49 / 3],
  country: [0.5094, 0.4964],
  europe: [0.72, 0.3755],
  world: [0.3775, 0.3837],
};

/** Свечение у основания флага — на ночных уровнях Страна, Европа, Мир. */
export const hasLevelGlow = (level: League): boolean =>
  level === 'country' || level === 'europe' || level === 'world';

export interface FlagPose {
  at: FlagPt;
  glow: number;
}

export interface FlagFlight {
  from: FlagPose;
  to: FlagPose;
  startedAt: number;
  durationMs: number;
}

export interface FlightSample {
  /** Текущая позиция флага в долях кадра 0..1. */
  at: FlagPt;
  /** Прозрачность свечения glow (0..1). */
  glow: number;
  /** Точка карточки «Ты здесь» (доли кадра): растворяется над `from`, проявляется над `to`. */
  hereAt: FlagPt;
  /** Прозрачность «Ты здесь» (0..1). */
  hereOpacity: number;
  /** Прозрачность локальных ярлыков уровня (ворота Района / следующая лига). */
  localOpacity: number;
  /** Перелёт завершён (`u >= 1`). */
  done: boolean;
}

/** Кривая `easeInOutCubic` совпадает с CSS `--motion-ease-in-out: cubic-bezier(0.65, 0, 0.35, 1)`. */
const easeInOut = (u: number): number => (u < 0.5 ? 4 * u * u * u : 1 - ((-2 * u + 2) ** 3) / 2);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export const restFlagPose = (level: League): FlagPose => ({
  at: LEVEL_FLAG_AT[level],
  glow: hasLevelGlow(level) ? 1 : 0,
});

/** Вычисляет текущую позу флага и прозрачности ярлыков на момент `now`. */
export function flightSample(flight: FlagFlight | null, restLevel: League, now: number): FlightSample {
  if (!flight) {
    const pose = restFlagPose(restLevel);
    return { at: pose.at, glow: pose.glow, hereAt: pose.at, hereOpacity: 1, localOpacity: 1, done: true };
  }
  const u = flight.durationMs <= 0 ? 1 : clamp((now - flight.startedAt) / flight.durationMs);
  const e = easeInOut(u);
  const at: FlagPt = [lerp(flight.from.at[0], flight.to.at[0], e), lerp(flight.from.at[1], flight.to.at[1], e)];
  const glow = lerp(flight.from.glow, flight.to.glow, e);
  return {
    at,
    glow,
    hereAt: u < 0.5 ? flight.from.at : flight.to.at,
    hereOpacity: Math.max(1 - smooth(u / 0.2), smooth((u - 0.78) / 0.22)),
    localOpacity: smooth((u - 0.55) / 0.45),
    done: u >= 1,
  };
}

/**
 * Запускает перелёт к `toLevel`; если предыдущий перелёт ещё идёт, подхватывает точную текущую
 * промежуточную точку и текущий `glow` (без рывка и залипания). В режиме `instant` возвращает `null`.
 */
export function startFlagFlight(
  current: FlagFlight | null,
  fromLevel: League,
  toLevel: League,
  now: number,
  instant: boolean,
): FlagFlight | null {
  if (instant || fromLevel === toLevel) return null;
  const from: FlagPose = current
    ? (() => {
        const snap = flightSample(current, fromLevel, now);
        return { at: snap.at, glow: snap.glow };
      })()
    : restFlagPose(fromLevel);
  return { from, to: restFlagPose(toLevel), startedAt: now, durationMs: FLIGHT_MS };
}
