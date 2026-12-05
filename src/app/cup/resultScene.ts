/**
 * Вратарь на итоге матча Кубка (Г11, кадры Э5.26–.28, .41, .43): поза повторяет исход, как в принятом макете.
 * Чистые данные для `MatchScene`: файлы уже лежат в общем манифесте `story-art.json`, новых картинок нет.
 */
import type { StoryArtKey } from '../art/storyArt';
import type { CupCard } from './resultCard';

export interface CupResultKeeper {
  art: StoryArtKey;
  kit: StoryArtKey;
  w: number;
  h: number;
  height: number;
  dx: number;
  bottom: number;
}

const KEEPERS = {
  win: { art: 'cupKeeperSad', kit: 'cupKeeperSadKit', w: 415, h: 396, height: 104, dx: 40, bottom: 322 },
  draw: { art: 'cupKeeperBall', kit: 'cupKeeperBallKit', w: 251, h: 506, height: 142, dx: 0, bottom: 322 },
  loss: { art: 'cupKeeperJoy', kit: 'cupKeeperJoyKit', w: 251, h: 424, height: 128, dx: 0, bottom: 322 },
} as const satisfies Record<string, CupResultKeeper>;

/** Вне итога Кубка вратаря этого слоя нет; `undefined` оставляет обычный итог урока без изменений. */
export function cupResultKeeper(kind: CupCard['kind'] | undefined): CupResultKeeper | null {
  return kind === undefined ? null : { ...KEEPERS[kind] };
}
