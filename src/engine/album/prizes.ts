/**
 * Награды задним числом (071 Т14, §1.13): призовые формы по порогам звёзд (`p-star1` за 30 ★, `p-star2` за 80 ★) и по титулу Кубка
 * (золото — `p-ystars` и `p-champ`, 068-Р23). Чистая и идемпотентная: «один раз» без флага — полученный приз уже лежит в `album.prize`,
 * второй вызов с теми же данными ничего не добавляет (071-Р11). Зовут свисток матча и открытие игрока (старое сохранение, обновление игры).
 */
import { grantPrizes } from './award';
import type { Album } from './section';

/** Порог звёзд → приз (`content/prizes.json`: «За 30 ★», «За 80 ★»). */
export const STAR_PRIZES: ReadonlyArray<{ id: string; stars: number }> = [
  { id: 'p-star1', stars: 30 },
  { id: 'p-star2', stars: 80 },
];

/** Призы за золотой титул Кубка (одно место с выдачей раундом — `engine/cup/finish.ts`). */
export const PRIZES_TITLE: readonly string[] = ['p-ystars', 'p-champ'];

export type CupTitle = { title: 'gold' | 'silver' | null } | null | undefined;

/** Звёзд всего по разделу курса: сумма лучших звёзд уроков. */
export const starsTotal = (course: { lessons: Record<string, { stars: number }> }): number => Object.values(course.lessons).reduce((a, l) => a + l.stars, 0);

/** Недостающие призы по порогам и титулу (`cup` — нет раздела или нет титула — титульных не ждём). Уже полученные не возвращаются. */
export function prizesDue(album: Pick<Album, 'prize'>, stars: number, cup?: CupTitle): string[] {
  const want = [...STAR_PRIZES.filter((p) => stars >= p.stars).map((p) => p.id), ...(cup?.title === 'gold' ? PRIZES_TITLE : [])];
  return want.filter((id) => !album.prize.includes(id));
}

/** Выдать недостающее: тот же альбом (по ссылке), если добавлять нечего; иначе альбом с новыми формами и их id по порядку. */
export function grantDue(album: Album, stars: number, cup?: CupTitle): { album: Album; fresh: string[] } {
  return grantPrizes(album, prizesDue(album, stars, cup));
}
