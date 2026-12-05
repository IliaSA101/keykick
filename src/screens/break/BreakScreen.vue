<script setup lang="ts">
/** Обязательный отдых: восстановленный BreakOverlay внутри общей StageScale, без кнопки пропуска. */
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { breakClockText, safeBreakFrom } from '../../app/break/guard';
import { useSession } from '../../app/save/session';
import { artUrl } from '../../art/assets';
import { breakLeft } from '../../engine/break/clock';
import { ru } from '../../i18n/ru';

const route = useRoute();
const router = useRouter();
const session = useSession();
const now = ref(Date.now());
const leftMs = computed(() => breakLeft(session.break.clock, now.value, session.break.settings));
const clock = computed(() => breakClockText(leftMs.value));
let timer: ReturnType<typeof globalThis.setInterval> | undefined;
let leaving = false;

function tick(): void {
  now.value = Date.now();
  if (leftMs.value > 0 || leaving) return;
  leaving = true;
  globalThis.clearInterval(timer);
  void router.replace(safeBreakFrom(route.query.from));
}

onMounted(() => {
  tick();
  if (!leaving) timer = globalThis.setInterval(tick, 1000);
});
onUnmounted(() => globalThis.clearInterval(timer));
</script>

<template>
  <div
    class="break"
    role="dialog"
    aria-modal="true"
    aria-labelledby="break-title"
  >
    <div class="card">
      <img
        class="watch"
        :src="artUrl('iconStopwatch')"
        alt=""
        width="256"
        height="256"
      >
      <h1 id="break-title">
        {{ ru.breakScreen.title }}
      </h1>
      <p class="lead">
        {{ ru.breakScreen.lead }}
      </p>
      <ul class="tips">
        <li
          v-for="tip in ru.breakScreen.tips"
          :key="tip"
        >
          {{ tip }}
        </li>
      </ul>
      <p class="left">
        {{ ru.breakScreen.left }}
      </p>
      <p
        class="clock"
        role="timer"
      >
        {{ clock }}
      </p>
    </div>
  </div>
</template>

<style scoped>
.break {
  position: absolute;
  inset: 0;
  z-index: 100;
  display: grid;
  place-items: center;
  padding: var(--space-4);
  background: rgb(12 12 36 / 0.92);
  overflow-y: auto;
}

.card {
  max-width: 560px;
  width: 100%;
  padding: var(--space-5);
  border-radius: 24px;
  background: linear-gradient(160deg, #2f5d4a, #1d3b30);
  box-shadow:
    0 0 0 3px rgb(244 194 74 / 0.5),
    0 16px 40px rgb(0 0 0 / 0.5);
  color: #fff6e0;
  text-align: center;
}

.watch {
  width: 96px;
  height: 96px;
}

h1 {
  margin: var(--space-2) 0;
  font-size: 2.4rem;
}

.lead {
  margin: 0 0 var(--space-3);
  font-size: 1.4rem;
  font-weight: 700;
}

.tips {
  margin: 0 auto var(--space-4);
  padding-left: 1.2em;
  max-width: 420px;
  text-align: left;
  line-height: 1.5;
}

.left {
  margin: 0;
  color: #d8e8de;
}

.clock {
  margin: 0;
  font-size: 3.2rem;
  font-weight: 900;
  color: #f4c24a;
  font-variant-numeric: tabular-nums;
}
</style>
