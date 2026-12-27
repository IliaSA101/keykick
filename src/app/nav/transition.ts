/**
 * Имя перехода `<Transition>` для пары маршрутов Дом ↔ Карта (М9, смотр 06.12).
 * Для всех остальных маршрутов (включая стенд кадров `frame` и `dev-frame`) и при `reduced: true` — пустая строка (мгновенная смена).
 */
export type HomeMapTransition = 'hm-out' | 'hm-in' | '';

export function routeTransitionName(
  fromName: string | symbol | null | undefined,
  toName: string | symbol | null | undefined,
  reduced = false,
): HomeMapTransition {
  if (reduced) return '';
  if (fromName === 'home' && toName === 'map') return 'hm-out';
  if (fromName === 'map' && toName === 'home') return 'hm-in';
  return '';
}
