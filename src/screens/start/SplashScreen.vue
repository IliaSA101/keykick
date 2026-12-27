<script setup lang="ts">
/**
 * Титульная заставка входа v2 на `#/` (072 Т36, Т52; принятый макет П17 `Э9.01–04`).
 * - Есть здоровый игрок (`resolveLastPlayer(device)` / `lastPid`): карточка игрока с надетой формой `wornLook`,
 *   главная кнопка «Играть! · Enter» → `session.choose(pid)` → `#/home`, кнопка «Сменить» ведёт на `#/who` (П16).
 * - Чистое устройство (нет игроков): приветственная карточка первого входа с кнопкой создания клуба → `#/start?step=club`.
 * - Кнопка «Что нового» и чип версии `v2.0 Бета · Двор` открывают единое окно `WhatsNewModal` (`Э9.03`).
 */
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import { hasV1Keys } from '../../app/players/v1';
import { useSession } from '../../app/save/session';
import { browserLocal, createKeyValue } from '../../app/save/storage';
import { openWhatsNew, whatsNewOpen } from '../../app/versions/whatsNew';
import type { BackgroundScene } from '../../app/sound/music';
import { artUrl } from '../../art/assets';
import { ENTER_DELAY, enterAllowed } from '../../components/panel/focusCycle';
import { useLayerKeys } from '../../components/panel/useLayerKeys';
import SplashBackdrop from '../../components/players/SplashBackdrop.vue';
import { oldVersionUrl } from '../../components/shell/footer';
import { useBackgroundSound } from '../../components/shell/sound';
import { APP_VERSION } from '../../engine/save/envelope';
import { shortVersionOf } from '../../engine/versions/news';
import { ru } from '../../i18n/ru';
import SplashPanel from './SplashPanel.vue';
import { buildSplashCards, pickSplashPlayer } from './splashModel';

const session = useSession();
const router = useRouter();
useBackgroundSound(computed<BackgroundScene>(() => 'menu'));

const versionLabel = ru.system.versionLabel.replace('{ver}', shortVersionOf(APP_VERSION));
const fromV1 = hasV1Keys(createKeyValue(browserLocal()));
const busy = ref(false);
const openedAt = globalThis.performance.now();

const snapshot = computed(() => {
  void session.device.value;
  void session.player.value;
  return session.transfer.here();
});

const cards = computed(() => buildSplashCards(snapshot.value.device, snapshot.value.players));
const active = computed(() => pickSplashPlayer(snapshot.value.device, cards.value));
const oldUrl = computed(() => oldVersionUrl(import.meta.env.BASE_URL, active.value?.name || undefined));

async function play(): Promise<void> {
  const target = active.value;
  if (busy.value || target === null) return;
  busy.value = true;
  try {
    await session.choose(target.pid);
    await router.push('/home');
  } finally {
    busy.value = false;
  }
}

function openWho(): void {
  if (busy.value) return;
  void router.push({ path: '/who', query: { from: '/' } });
}

function startNew(): void {
  if (busy.value) return;
  void router.push({ path: '/start', query: { step: 'club' } });
}

function loadLost(): void {
  if (busy.value) return;
  void router.push({ path: '/start', query: { step: 'load' } });
}

function onKey(e: KeyboardEvent): void {
  if (whatsNewOpen.value) return;
  if (e.key !== 'Enter') return;
  const tag = (e.target as HTMLElement | null)?.tagName;
  if (tag === 'BUTTON' || tag === 'A') return;
  if (!enterAllowed({ repeat: e.repeat, openedAt, now: e.timeStamp, delay: ENTER_DELAY })) {
    e.preventDefault();
    return;
  }
  e.preventDefault();
  if (active.value !== null) void play();
  else startNew();
}
useLayerKeys(onKey);
</script>

<template>
  <SplashBackdrop
    :blur="whatsNewOpen"
    shade="scrim"
  >
    <section
      v-if="!whatsNewOpen"
      class="w3-splash"
      :aria-label="ru.frame.logoAlt"
    >
      <img
        class="w3-logo"
        :src="artUrl('logo')"
        :alt="ru.frame.logoAlt"
      >

      <SplashPanel
        :active="active"
        :from-v1="fromV1"
        :busy="busy"
        :old-url="oldUrl"
        @play="play"
        @swap="openWho"
        @start-new="startNew"
        @load-lost="loadLost"
        @open-news="openWhatsNew"
      />
    </section>

    <button
      v-if="!whatsNewOpen"
      type="button"
      class="w3-ver-pill"
      @click="openWhatsNew"
    >
      {{ versionLabel }} · {{ ru.league.names.yard }}
    </button>
  </SplashBackdrop>
</template>

<style scoped>
.w3-splash,
.w3-splash * {
  box-sizing: border-box;
}
.w3-splash {
  position: absolute;
  left: calc(var(--stage-inset, 0px) + 38px);
  top: 50%;
  transform: translateY(-50%);
  width: 432px;
  padding: 22px 24px 20px;
  border-radius: 20px;
  background: rgb(22 24 68 / 0.84);
  backdrop-filter: blur(10px);
  border: 1.5px solid rgb(255 255 255 / 0.22);
  box-shadow: 0 22px 54px rgb(6 7 26 / 0.64);
  z-index: 3;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
}
.w3-logo {
  width: 320px;
  height: auto;
  display: block;
  filter: drop-shadow(0 6px 16px rgb(0 0 0 / 0.52));
}
.w3-ver-pill {
  position: absolute;
  right: calc(var(--stage-inset, 0px) + 18px);
  bottom: 16px;
  z-index: 5;
  padding: 7px 15px;
  border-radius: 999px;
  background: rgb(21 20 58 / 0.88);
  backdrop-filter: blur(8px);
  border: 1.5px solid rgb(184 202 246 / 0.52);
  color: #ffffff;
  font-family: inherit;
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.02em;
  box-shadow: 0 6px 18px rgb(6 7 26 / 0.6);
  cursor: pointer;
  transition: background-color 120ms ease, border-color 120ms ease, box-shadow 120ms ease;
}
@media (hover: hover) {
  .w3-ver-pill:hover {
    border-color: #ffffff;
    background: rgb(42 46 112 / 0.94);
    box-shadow:
      0 0 12px 2px rgb(255 246 224 / 0.3),
      0 6px 18px rgb(6 7 26 / 0.6);
  }
}
.w3-ver-pill:focus-visible {
  outline: 3px solid var(--text);
  outline-offset: 2px;
}
</style>
