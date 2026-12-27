<script setup lang="ts">
/**
 * Экран выбора и смены игрока «Кто играет?» на `#/who` (072 Т52, принятый макет П16 `Э9.05–08`, `072-Р5`).
 * - Размытый фон дворовой заставки, кнопка звука, список профилей (1–16) с вертикальной прокруткой.
 * - Закреплённая кнопка «+ Новый игрок» (или строка лимита при 16 из 16), 0 прямых ссылок на `#/parent` (страж С3).
 * - Выбор карточки переключает игрока (`session.choose`) и ведёт в его Дом; `Назад · Esc` возвращает туда, откуда пришли.
 */
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { lessonOrder } from '../../app/packs/usePack';
import { buildPlayerCards, pickActivePlayer, pluralRu, safeBackPath } from '../../app/players/cards';
import { useSession } from '../../app/save/session';
import type { BackgroundScene } from '../../app/sound/music';
import KeyButton from '../../components/kit/KeyButton.vue';
import { useLayerKeys } from '../../components/panel/useLayerKeys';
import SplashBackdrop from '../../components/players/SplashBackdrop.vue';
import { useBackgroundSound } from '../../components/shell/sound';
import { MAX_PLAYERS } from '../../engine/players/entry';
import { ru } from '../../i18n/ru';
import WhoCard from './WhoCard.vue';

const session = useSession();
const route = useRoute();
const router = useRouter();
useBackgroundSound(computed<BackgroundScene>(() => 'menu'));

const order = ref<string[]>([]);
const busy = ref(false);
const gridRef = ref<HTMLElement | null>(null);

onMounted(() => {
  void lessonOrder().then((list) => {
    if (list.length > 0) order.value = list;
  });
});

const snapshot = computed(() => {
  void session.device.value;
  void session.player.value;
  return session.transfer.here();
});

const cards = computed(() => buildPlayerCards(snapshot.value.device, snapshot.value.players, order.value));
const currentPid = computed(() => {
  const cur = session.player.value.kind === 'ok' ? session.player.value.env.pid : undefined;
  return pickActivePlayer(snapshot.value.device, cards.value, cur)?.pid;
});
const freeSlots = computed(() => Math.max(0, MAX_PLAYERS - (snapshot.value.device?.players.length ?? cards.value.length)));
const canAdd = computed(() => freeSlots.value > 0);
const addSub = computed(() => {
  const n = freeSlots.value;
  return `${ru.players.addLead} ${n} ${pluralRu(n, ru.players.places)} ${ru.handsHelp.of} ${MAX_PLAYERS}`;
});

async function pickPlayer(pid: string): Promise<void> {
  if (busy.value) return;
  busy.value = true;
  try {
    await session.choose(pid);
    await router.push(route.query.next ? safeBackPath(route.query.next, true) : '/home');
  } finally {
    busy.value = false;
  }
}

function startNew(): void {
  if (busy.value || !canAdd.value) return;
  void router.push({ path: '/start', query: { step: 'club', create: '1', from: '/who' } });
}

function goBack(): void {
  if (busy.value) return;
  const hasPlayer = session.player.value.kind === 'ok';
  void router.push(safeBackPath(route.query.from, hasPlayer));
}

function moveCardFocus(step: number): void {
  const buttons = Array.from(gridRef.value?.querySelectorAll<HTMLButtonElement>('button.who-card') ?? []);
  if (buttons.length === 0) return;
  const idx = buttons.indexOf(globalThis.document.activeElement as HTMLButtonElement);
  const next = idx < 0 ? 0 : (idx + step + buttons.length) % buttons.length;
  buttons[next]?.focus();
}

function onKey(e: KeyboardEvent): void {
  if (e.key === 'Escape') {
    e.preventDefault();
    goBack();
    return;
  }
  if (e.key === 'ArrowRight') { e.preventDefault(); moveCardFocus(1); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); moveCardFocus(-1); }
  else if (e.key === 'ArrowDown') { e.preventDefault(); moveCardFocus(2); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); moveCardFocus(-2); }
}
useLayerKeys(onKey);
</script>

<template>
  <SplashBackdrop
    blur
    shade="vignette"
  >
    <section
      class="who-modal"
      :aria-label="ru.players.title"
    >
      <header class="who-head">
        <div>
          <h1 class="who-title">
            {{ ru.players.title }}
          </h1>
          <p class="who-sub">
            {{ canAdd ? ru.players.sub : ru.players.subFull }}
          </p>
        </div>
        <KeyButton
          quiet
          :sub="ru.kit.esc"
          @click="goBack"
        >
          {{ ru.kit.back }}
        </KeyButton>
      </header>

      <div class="who-scroll">
        <div
          ref="gridRef"
          class="who-grid"
        >
          <WhoCard
            v-for="card in cards"
            :key="card.pid"
            :card="card"
            :active="currentPid === card.pid"
            :disabled="busy"
            @pick="pickPlayer"
          />
        </div>
      </div>

      <footer class="who-foot">
        <template v-if="canAdd">
          <button
            type="button"
            class="who-add"
            :disabled="busy"
            @click="startNew"
          >
            <span class="who-add-plus">{{ ru.players.newPlayer }}</span>
            <span class="who-add-sub">{{ addSub }}</span>
          </button>
          <div class="who-note">
            <span>{{ ru.players.noteLeft }}</span>
            <span>{{ ru.players.noteRight }}</span>
          </div>
        </template>
        <div
          v-else
          class="who-full-line"
        >
          {{ ru.players.fullLine }}
        </div>
      </footer>
    </section>
  </SplashBackdrop>
</template>

<style scoped>
.who-modal,
.who-modal * {
  box-sizing: border-box;
}
.who-modal {
  position: relative;
  z-index: 4;
  width: 960px;
  max-width: calc(100% - 36px);
  max-height: calc(100% - 32px);
  border-radius: 18px;
  background: rgb(24 24 66 / 0.94);
  border: 1.5px solid rgb(232 236 255 / 0.78);
  padding: 18px 22px 16px;
  box-shadow: 0 18px 50px rgb(6 6 24 / 0.72);
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.who-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-shrink: 0;
}
.who-title {
  margin: 0;
  font-size: 24px;
  font-weight: 800;
  line-height: 1.2;
}
.who-sub {
  margin: 2px 0 0;
  font-size: 13px;
  color: var(--text-muted);
}
.who-scroll {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 2px 4px 2px 2px;
  scrollbar-width: thin;
  scrollbar-color: rgb(164 174 238 / 0.55) rgb(16 18 52 / 0.45);
}
.who-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.who-foot {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.who-add {
  width: 100%;
  min-height: 76px;
  padding: 12px 16px;
  border-radius: 15px;
  border: 2px dashed rgb(232 236 255 / 0.72);
  background: rgb(28 30 78 / 0.78);
  color: var(--text);
  font-family: inherit;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  text-align: center;
  cursor: pointer;
  transition: border-color 120ms ease-out, background-color 120ms ease-out;
}
.who-add:hover:not(:disabled) {
  border-color: #ffffff;
  background: rgb(40 44 110 / 0.92);
}
.who-add:focus-visible {
  outline: 3px solid var(--text);
  outline-offset: 2px;
}
.who-add-plus {
  font-size: 20px;
  font-weight: 800;
  color: #8ef0ae;
}
.who-add-sub {
  font-size: 13px;
  color: var(--text-muted);
}
.who-note {
  padding: 9px 14px;
  border-radius: 10px;
  background: rgb(28 30 78 / 0.85);
  border: 1px solid rgb(164 174 238 / 0.34);
  font-size: 13px;
  color: var(--text-muted);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.who-full-line {
  padding: 8px 4px 2px;
  border-top: 1px solid rgb(164 174 238 / 0.22);
  font-size: 13px;
  font-weight: 600;
  color: #cfd5f6;
  text-align: center;
  line-height: 1.35;
}
</style>
