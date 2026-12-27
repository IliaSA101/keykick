/**
 * Кликабельность логотипа в верхней шапке (072 Т36, Момент 15):
 * вне активного матча, оцениваемого тура, штрафных, мини-игры и мастера первого запуска
 * логотип ведёт на титульную заставку входа `#/`.
 */

const ACTIVE_GAME_ROUTES = new Set(['match', 'school-tour', 'school-kicks', 'base-game']);

/** Можно ли по клику на логотип в шапке перейти на титульную заставку `#/`. */
export function logoCanGoSplash(opts: { match: boolean; firstRun: boolean; routeName?: string }): boolean {
  if (opts.match || opts.firstRun) return false;
  if (opts.routeName !== undefined && ACTIVE_GAME_ROUTES.has(opts.routeName)) return false;
  return true;
}
