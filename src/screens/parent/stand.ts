/**
 * Что стенд кадров (`screens/frame/FrameStand.vue`, только в разработке) сообщает странице родителя: файл, выбранный на кадре «Загрузить файл»,
 * вкладка игрока, шаг блока «Игроки» (`ask` — «Удалить игрока?», `clear` — «Очистить корзину», `back` — «Вернуть» уже нажато, `restart` — «Начать заново: <имя>?» у битого игрока) и прокрутка к блоку.
 * Страница берёт это через `inject(PARENT_STAND)`; в игре поставщика нет — страница работает как всегда.
 */
import { inject } from 'vue';
import type { ParentPlayerTab, ParentScope, ParentTab } from '../../engine/parent/dashboard';

export interface ParentStand {
  fileText?: string;
  scope?: ParentScope;
  tab?: string;
  section?: ParentTab;
  step?: 'ask' | 'clear' | 'clearAll' | 'dropOne' | 'back' | 'restart';
  scroll?: 'players';
}

/** Определяет масштаб (`player | shared | probe`) и личную под-вкладку кадра стенда Э6 (075-Р5). */
export function resolveStandMode(
  s: ParentStand,
  opts: { hasBinned?: boolean; playersCount?: number } = {},
): { scope: ParentScope; tab: ParentPlayerTab } {
  if (s.scope === 'probe' || s.section === 'probe') return { scope: 'probe', tab: 'stats' };
  if (
    s.scope === 'shared'
    || Boolean(s.fileText)
    || s.step === 'clear'
    || s.step === 'clearAll'
    || s.step === 'dropOne'
    || s.step === 'back'
    || (s.scroll === 'players' && s.step === undefined && Boolean(opts.hasBinned))
  ) {
    return { scope: 'shared', tab: 'stats' };
  }
  if ((opts.playersCount ?? 1) <= 0) return { scope: 'shared', tab: 'stats' };
  const tab: ParentPlayerTab = s.section ?? (s.step === 'ask' ? 'danger' : 'stats');
  return { scope: 'player', tab };
}

/** Ключ поставщика: стенд отдаёт функцию, чтобы страница читала актуальное значение. */
export const PARENT_STAND = 'kk-parent-stand';

/** В `setup` страницы: стоит ли страница на стенде кадров (поставщик есть) — служебные блоки там не показываем. */
export const useOnParentStand = (): boolean => inject<(() => ParentStand) | undefined>(PARENT_STAND, undefined) !== undefined;

/** В `setup` страницы: функция, читающая состояние стенда (вне стенда — пустое). */
export const useParentStand = (): (() => ParentStand) => inject<(() => ParentStand) | undefined>(PARENT_STAND, undefined) ?? (() => ({}));
