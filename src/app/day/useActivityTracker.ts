/**
 * Браузерный трекер активного времени по 4 категориям (Момент 11): рядом с `useBreakInput`.
 * Порог простоя — 4 минуты, сброс дельт в раздел `day` через `addActivity` — раз в 30 с,
 * при смене маршрута/режима, на `visibilitychange` (hidden) и на `pagehide`.
 */
import { onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import {
  ACTIVITY_FLUSH_MS,
  activityAction,
  activityFlush,
  activityKindOf,
  activitySwitch,
  createActivityState,
} from '../../engine/day/activity';
import { emptyDay, type ActivityKind, type Day } from '../../engine/day/section';
import type { Session } from '../save/session';

/** Переопределение категории для модальной учебной игры (перерыв матча или База). */
const activityOverride = ref<ActivityKind | null>(null);

export function setActivityOverride(kind: ActivityKind | null): void {
  activityOverride.value = kind;
}

export function useActivityTracker(session: Session): void {
  const route = useRoute();
  let state = createActivityState();
  let ownerPid: string | null = null;
  let timer: ReturnType<typeof globalThis.setInterval> | undefined;

  const currentKind = (): ActivityKind | null =>
    activityKindOf(route.path, route.query, activityOverride.value);

  const flush = (): void => {
    if (session.player.value.kind !== 'ok' || session.status.value !== 'ok') return;
    if (ownerPid !== session.player.value.pid) return;
    const now = new Date();
    const dayStr = now.toLocaleDateString('sv-SE');
    const hour = now.getHours();
    const curDay = (session.player.value.env.sections.day?.data as Day | undefined) ?? emptyDay();
    const res = activityFlush(state, curDay, dayStr, hour);
    state = res.state;
    if (res.changed) session.save({ day: res.day });
  };

  const onAction = (): void => {
    if (session.player.value.kind !== 'ok' || session.status.value !== 'ok') return;
    if (ownerPid !== session.player.value.pid) {
      ownerPid = session.player.value.pid;
      state = createActivityState();
    }
    state = activityAction(state, currentKind(), Date.now());
  };

  const onPageHide = (): void => {
    state = activitySwitch(state, null, Date.now());
    flush();
  };

  const onVisibility = (): void => {
    if (globalThis.document?.visibilityState === 'hidden') {
      state = activitySwitch(state, null, Date.now());
      flush();
    }
  };

  const stopPlayerWatch = watch(
    () => (session.player.value.kind === 'ok' ? session.player.value.pid : null),
    (pid) => {
      ownerPid = pid;
      state = createActivityState();
    },
    { immediate: true, flush: 'sync' },
  );

  const stopRouteWatch = watch(
    [() => route.path, () => route.query.play, activityOverride],
    () => {
      state = activitySwitch(state, currentKind(), Date.now());
      flush();
    },
    { immediate: true },
  );

  onMounted(() => {
    globalThis.addEventListener('keydown', onAction, true);
    globalThis.addEventListener('pointerdown', onAction, true);
    globalThis.addEventListener('pagehide', onPageHide);
    globalThis.document?.addEventListener('visibilitychange', onVisibility);
    timer = globalThis.setInterval(flush, ACTIVITY_FLUSH_MS);
  });

  onUnmounted(() => {
    stopRouteWatch();
    stopPlayerWatch();
    if (timer !== undefined) globalThis.clearInterval(timer);
    globalThis.removeEventListener('keydown', onAction, true);
    globalThis.removeEventListener('pointerdown', onAction, true);
    globalThis.removeEventListener('pagehide', onPageHide);
    globalThis.document?.removeEventListener('visibilitychange', onVisibility);
    flush();
  });
}
