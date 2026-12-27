/**
 * Графика Кубка и сюжета (068 Т4): манифест `content/story-art.json` (имя → файл в `public/`). Грузится по требованию
 * экраном Кубка, газетой и комиксами — в первую загрузку Дома не входит (тест веса `tests/art/art.test.ts`).
 */
import manifest from '../../content/story-art.json';
import { YARD_VIDEOS, type VideoId } from '../../engine/story';

export type StoryArtKey = keyof typeof manifest.files;
export type StoryVideoKey = keyof typeof manifest.video;

/** Полный адрес картинки с учётом подраздела /keykick/ на GitHub Pages. */
export function storyArtUrl(key: StoryArtKey): string {
  return import.meta.env.BASE_URL + manifest.files[key];
}

/** Адрес серии видеохроники Двора 1–5 (074-Р6, Момент 25). */
export function yardVideoUrl(id: VideoId): string {
  const item = YARD_VIDEOS.find((v) => v.id === id);
  const key: StoryVideoKey = item?.key ?? 'yardTitle';
  return import.meta.env.BASE_URL + manifest.video[key];
}
