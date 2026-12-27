/**
 * Данные и навигация пяти шагов справки «Как держать руки» (072 Т25, Ц2.5).
 * Чистый модуль без Vue и DOM: используется `HandsHelpModal.vue` и проверяется модульным тестом.
 */
import type { ArtKey } from '../../art/assets';

/** Коды подсвеченных клавиш для шагов 2, 3, 4 и 5 (раскладка jcuken-win). */
export const MARK_KEYS = ['KeyF', 'KeyJ'] as const;
export const HOME_KEYS = ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon', 'Space'] as const;
export const LEFT_INDEX_KEYS = ['KeyR', 'KeyT', 'KeyF', 'KeyG', 'KeyV', 'KeyB'] as const;
export const REACH_KEYS = ['KeyF', 'KeyG'] as const;

export interface SplitVisual {
  art: ArtKey;
  lit: readonly string[];
  target?: string;
}

export const SPLIT_STEPS: Readonly<Partial<Record<number, SplitVisual>>> = {
  1: { art: 'handsStep2', lit: MARK_KEYS },
  2: { art: 'handsStep3', lit: HOME_KEYS },
  4: { art: 'handsStep4', lit: REACH_KEYS, target: 'KeyG' },
};

export const ZONE_PILLS = [
  { key: 'pinky', color: 'var(--zone-pinky)' },
  { key: 'ring', color: 'var(--zone-ring)' },
  { key: 'middle', color: 'var(--zone-middle)' },
  { key: 'index', color: 'var(--zone-index)' },
  { key: 'thumb', color: 'var(--zone-thumb)' },
] as const;

/** Новый индекс шага по нажатию стрелки влево/вправо; null — клавиша не листает справку. */
export function nextHelpStep(current: number, key: string, total: number): number | null {
  if (key !== 'ArrowLeft' && key !== 'ArrowRight') return null;
  const delta = key === 'ArrowRight' ? 1 : -1;
  return Math.max(0, Math.min(total - 1, current + delta));
}
