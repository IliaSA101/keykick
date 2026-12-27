<script setup lang="ts">
/** Заглушка экрана лиги: вёрстку делают волны 2–5 (спека 063); здесь — только маршрут и подпись. У `who` — аварийный выход до отдельного экрана выбора игрока (071 Т15). */
import { onMounted, onUnmounted } from 'vue';
import { useRouter } from 'vue-router';
import { ru } from '../../i18n/ru';

const props = defineProps<{ title: string; homeExit?: boolean }>();
const router = useRouter();
function goHome(): void {
  void router.push('/home');
}
function onKey(e: KeyboardEvent): void {
  if (e.key !== 'Escape' || e.defaultPrevented) return;
  e.preventDefault();
  goHome();
}
onMounted(() => {
  if (props.homeExit === true) globalThis.addEventListener('keydown', onKey);
});
onUnmounted(() => {
  if (props.homeExit === true) globalThis.removeEventListener('keydown', onKey);
});
</script>

<template>
  <main class="stub">
    <h1>{{ title }}</h1>
    <p>{{ ru.frame.stubHint }}</p>
    <button
      v-if="homeExit"
      type="button"
      class="key-btn quiet close home-exit"
      @click="goHome"
    >
      {{ ru.frame.menu.home }}
    </button>
  </main>
</template>

<style scoped>
.stub {
  position: absolute;
  inset: 0;
  display: grid;
  place-content: center;
  gap: var(--space-3);
  text-align: center;
}
.home-exit {
  justify-self: center;
}
</style>
