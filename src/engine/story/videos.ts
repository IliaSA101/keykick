/**
 * 5-серийная видеохроника Двора (074-Р6, Моменты 14 и 25, лист В1 R9): единый источник порогов `[6, 11, 22, 33]` + `cupWon`
 * из `src/content/story-yard.json`. Чистые функции: какие серии открыты, какие ждут автопремьеры (правило схлопывания —
 * показывается только самая поздняя, ранние молча помечаются показанными) и пометка показа.
 */
import cfg from '../../content/story-yard.json';
import type { Story, VideoId } from './section';

export type YardVideoKey = 'yard1' | 'yard2' | 'yard3' | 'yard4' | 'yardTitle';

export interface YardVideo {
  id: VideoId;
  cur?: number;
  cupWon?: boolean;
  key: YardVideoKey;
  title: string;
}

export const YARD_VIDEOS: readonly YardVideo[] = cfg.videos as readonly YardVideo[];

/** Открытые серии по порядку 1..5: пороги `[6, 11, 22, 33]` + золотой титул Кубка (`cupWon`). */
export function openVideos(cur: number, cupWon: boolean): VideoId[] {
  return YARD_VIDEOS
    .filter((v) => (v.cur !== undefined && cur >= v.cur) || (v.cupWon === true && cupWon))
    .map((v) => v.id);
}

/** Все открытые, но ещё не показанные серии (по возрастанию). */
export function dueVideos(story: Story, cur: number, cupWon: boolean): VideoId[] {
  const seen = story.videos ?? {};
  return openVideos(cur, cupWon).filter((id) => seen[id] === undefined);
}

/** Самая поздняя непоказанная серия (правило схлопывания 074-Р6); нет — `null`. */
export function dueVideo(story: Story, cur: number, cupWon: boolean): VideoId | null {
  return dueVideos(story, cur, cupWon).at(-1) ?? null;
}

/** Пометить серии показанными (или схлопнутыми); ничего нового — возвращает тот же объект `Story`. */
export function markVideosShown(story: Story, ids: readonly VideoId[], day: number): Story {
  const prev = story.videos ?? {};
  const add = ids.filter((id) => prev[id] === undefined);
  if (add.length === 0) return story;
  const videos: Partial<Record<VideoId, number>> = { ...prev };
  for (const id of add) videos[id] = day;
  return { ...story, videos };
}

/** Заголовок серии по id; нет — пустая строка. */
export function videoTitleOf(id: VideoId): string {
  return YARD_VIDEOS.find((v) => v.id === id)?.title ?? '';
}
