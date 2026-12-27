/**
 * Вратарь на сцене и итоге матча Кубка (Г11, кадры Э5.26–.28, .41, .43; 074-Р3 Момент 26):
 * все 6 перекрашиваемых спрайтов из `story-art.json` (`ready`, `dive`, `jump`, `ball`, `joy`, `sad`).
 */
import type { StoryArtKey } from '../art/storyArt';
import type { Shown } from '../match/effects';
import type { CupCard } from './resultCard';

export type CupKeeperPose = 'ready' | 'dive' | 'jump' | 'ball' | 'joy' | 'sad';

export interface CupResultKeeper {
  art: StoryArtKey;
  kit: StoryArtKey;
  w: number;
  h: number;
  height: number;
  dx: number;
  bottom: number;
}

export const CUP_KEEPERS: Readonly<Record<CupKeeperPose, CupResultKeeper>> = {
  ready: { art: 'cupKeeperReady', kit: 'cupKeeperReadyKit', w: 400, h: 498, height: 134, dx: -110, bottom: 322 },
  dive: { art: 'cupKeeperDive', kit: 'cupKeeperDiveKit', w: 610, h: 445, height: 120, dx: 24, bottom: 318 },
  jump: { art: 'cupKeeperJump', kit: 'cupKeeperJumpKit', w: 197, h: 544, height: 146, dx: 16, bottom: 316 },
  ball: { art: 'cupKeeperBall', kit: 'cupKeeperBallKit', w: 251, h: 506, height: 142, dx: 0, bottom: 322 },
  joy: { art: 'cupKeeperJoy', kit: 'cupKeeperJoyKit', w: 251, h: 424, height: 128, dx: 0, bottom: 322 },
  sad: { art: 'cupKeeperSad', kit: 'cupKeeperSadKit', w: 415, h: 396, height: 104, dx: 40, bottom: 322 },
};

const RESULT_POSE: Readonly<Record<CupCard['kind'], CupKeeperPose>> = {
  win: 'sad',
  draw: 'ball',
  loss: 'joy',
};

/** Вне итога Кубка вратаря этого слоя нет; `undefined` оставляет обычный итог урока без изменений. */
export function cupResultKeeper(kind: CupCard['kind'] | undefined): CupResultKeeper | null {
  return kind === undefined ? null : { ...CUP_KEEPERS[RESULT_POSE[kind]] };
}

/**
 * Поза живого вратаря Кубка по возгласу атаки и фазе полёта мяча (074-Р3 Момент 26):
 * - на стенде кадров (`staticMotion`) и без возгласа — статичная стойка `ready`;
 * - `goal`: бросок `dive` → после ~280 мс полёта `sad`;
 * - `save`: бросок `dive` (или `jump` при верхнем ударе) → после ~280 мс фиксация `ball`;
 * - `concede`: радость соперника `joy`.
 */
export function cupKeeperPose(
  shout: Shown['shout'],
  settled: boolean,
  staticMotion = false,
  high = false,
): CupKeeperPose {
  if (staticMotion || shout === null || shout === 'warm') return 'ready';
  if (shout === 'goal') return settled ? 'sad' : 'dive';
  if (shout === 'save') return settled ? 'ball' : (high ? 'jump' : 'dive');
  return 'joy';
}

/** Спрайт вратаря Кубка по имени позы. */
export const cupKeeperSprite = (pose: CupKeeperPose): CupResultKeeper => ({ ...CUP_KEEPERS[pose] });
