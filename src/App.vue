<script setup lang="ts">
/** Оболочка: сцена-масштаб, шапка, окно маршрута, плашка сеанса, служебные окна (обновление, квота). Входные экраны (`meta.bare`) — без обычной шапки; у первого запуска — только логотип и звук (067-Р288). */
import { computed, onUnmounted, ref } from 'vue';
import { RouterView, useRoute, useRouter } from 'vue-router';
import { useBreakInput } from './app/break/input';
import { useActivityTracker } from './app/day/useActivityTracker';
import { routeTransitionName } from './app/nav/transition';
import { useSession } from './app/save/session';
import HeadWindows from './screens/head/HeadWindows.vue';
import SessionNotice from './components/shell/SessionNotice.vue';
import ShellHeader from './components/shell/ShellHeader.vue';
import { useHeaderInset } from './components/home/useStageWidth';
import StageScale from './components/shell/StageScale.vue';
import SystemWindows from './screens/system/SystemWindows.vue';

const route = useRoute();
const router = useRouter();
const session = useSession();
useBreakInput(session);
useActivityTracker(session);
const bare = computed(() => route.meta.bare === true);
const firstRun = computed(() => route.meta.firstRun === true);
const headerInset = useHeaderInset(() => String(route.name ?? ''));
const name = computed(() => (session.player.value.kind === 'ok' ? session.player.value.env.name : ''));

/** М9: быстрый переход камеры только для пары Дом ↔ Карта; для остальных маршрутов и стенда — пусто (мгновенная смена). */
const transitionName = ref<string>('');
/** Уход без CSS-анимации через микрозадачу, чтобы `afterLeave` в `mode="out-in"` не вызывал `update()` синхронно внутри `patch`. */
function onInstantLeave(el: Element, done: () => void): void {
  void el;
  globalThis.queueMicrotask(done);
}
const stopTransitionGuard = router.beforeResolve((to, from) => {
  const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  transitionName.value = routeTransitionName(from.name, to.name, reduced);
});
onUnmounted(() => {
  stopTransitionGuard();
});
</script>

<template>
  <StageScale>
    <ShellHeader
      v-if="!bare || firstRun"
      :first-run="firstRun"
      :inset="headerInset"
      :page="route.query.win === 'club' ? 'club' : String(route.meta.menu ?? route.name ?? '')"
    />
    <RouterView v-slot="{ Component }">
      <Transition
        :name="transitionName"
        :css="transitionName !== ''"
        mode="out-in"
        @leave="transitionName === '' ? onInstantLeave : undefined"
      >
        <component :is="Component" />
      </Transition>
    </RouterView>
    <SessionNotice
      :status="session.status.value"
      :player-name="name"
      :bare="bare"
      :break-error="session.breakError.value !== null"
    />
    <HeadWindows v-if="!firstRun" />
    <SystemWindows />
  </StageScale>
</template>

<style>
/* М9: плавный переход камеры Дом ↔ Карта (out-in: 160 мс уход + 220 мс вход = 380 мс, без одновременного DOM). */
.hm-out-leave-active,
.hm-in-leave-active {
  transition:
    transform 160ms var(--motion-ease-in-out),
    opacity 160ms var(--motion-ease-in-out);
  transform-origin: 50% 50%;
  will-change: transform, opacity;
  pointer-events: none;
}
.hm-out-enter-active,
.hm-in-enter-active {
  transition:
    transform 220ms var(--motion-ease-in-out),
    opacity 220ms var(--motion-ease-in-out);
  transform-origin: 50% 50%;
  will-change: transform, opacity;
}
/* Дом → Карта: лёгкий отъезд */
.hm-out-leave-to {
  opacity: 0;
  transform: scale(calc(1 - 0.06 * var(--motion-k, 1)));
}
.hm-out-enter-from {
  opacity: 0;
  transform: scale(calc(1 + 0.06 * var(--motion-k, 1)));
}
/* Карта → Дом: лёгкий наезд */
.hm-in-leave-to {
  opacity: 0;
  transform: scale(calc(1 + 0.06 * var(--motion-k, 1)));
}
.hm-in-enter-from {
  opacity: 0;
  transform: scale(calc(1 - 0.06 * var(--motion-k, 1)));
}
@media (prefers-reduced-motion: reduce) {
  .hm-out-enter-active,
  .hm-out-leave-active,
  .hm-in-enter-active,
  .hm-in-leave-active {
    transition: opacity var(--motion-fast) ease-out;
  }
}
</style>
