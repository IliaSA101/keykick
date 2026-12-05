/**
 * Ширина сцены в базовых px (1138 на 1920, 1024 на узком окне) — следит за размером окна. Нужна картинке двора (`HomeScene`):
 * Дом и фон первого запуска берут её отсюда, а не считают каждый свою.
 */
import { computed, onBeforeUnmount, onMounted, ref, type ComputedRef } from 'vue';
import { stageScale } from '../shell/stageScale';
import { sceneInsetOf } from './geometry';
import { cupOffOf } from '../cup/cupGeo';
import { offOf as yardOffOf } from './yardGeometry';

export function useStageWidth(): ComputedRef<number> {
  const win = ref({ w: globalThis.innerWidth, h: globalThis.innerHeight });
  const onResize = (): void => void (win.value = { w: globalThis.innerWidth, h: globalThis.innerHeight });
  onMounted(() => globalThis.addEventListener('resize', onResize));
  onBeforeUnmount(() => globalThis.removeEventListener('resize', onResize));
  return computed(() => stageScale(win.value.w, win.value.h).width);
}

/** Только сцены с размытым продолжением; матч, листы ЭБ, phone и первый запуск сохраняют прежнюю геометрию. */
export function headerInsetOf(routeName: string, width: number): number {
  if (routeName === 'home' || routeName === 'museum' || routeName === 'locker') return sceneInsetOf(width);
  if (routeName === 'cup') return cupOffOf(width);
  if (routeName === 'map' || routeName === 'path') return Math.max(0, yardOffOf(width));
  return 0;
}

/** Общий отступ шапки до фактического края основной картинки широкой сцены (071 Т19; журнал 23.11, 4.20). */
export function useHeaderInset(routeName: () => string): ComputedRef<number> {
  const width = useStageWidth();
  return computed(() => headerInsetOf(routeName(), width.value));
}
