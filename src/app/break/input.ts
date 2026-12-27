/** Браузерный шов перерыва: нейтральный capture-ввод, соседние вкладки и синхронный pagehide-flush. */
import { onMounted, onUnmounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { breakLeft } from '../../engine/break/clock';
import { isFrameRoute } from '../../engine/players/entry';
import { storePrefix, type Session } from '../save/session';
import { breakAddress, breakPathFree } from './guard';

export function useBreakInput(session: Session): void {
  const route = useRoute();
  const router = useRouter();

  const action = (): void => {
    if (!breakPathFree(route.path)) session.break.action();
  };
  const pagehide = (): void => {
    session.break.flush();
  };
  const storage = (event: StorageEvent): void => {
    const isolated = route.path === '/phone' || route.path.startsWith('/dev/') || isFrameRoute(`#${route.path}`);
    if (isolated || event.key !== `${storePrefix()}device`) return;
    const state = session.break.sync();
    if (!breakPathFree(route.path) && breakLeft(state.clock, Date.now(), state.settings) > 0) {
      void router.replace(breakAddress(route.fullPath));
    }
  };

  onMounted(() => {
    globalThis.addEventListener('keydown', action, true);
    globalThis.addEventListener('pointerdown', action, true);
    globalThis.addEventListener('pagehide', pagehide);
    globalThis.addEventListener('storage', storage);
  });
  onUnmounted(() => {
    // Общий Session переживает HMR/remount: здесь снимаются только DOM listeners, controller остаётся живым.
    globalThis.removeEventListener('keydown', action, true);
    globalThis.removeEventListener('pointerdown', action, true);
    globalThis.removeEventListener('pagehide', pagehide);
    globalThis.removeEventListener('storage', storage);
  });
}
