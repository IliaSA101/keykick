<script setup lang="ts">
/**
 * Шапка — `topbar` из kit.mjs, одна на всю игру: логотип, пять пунктов меню (063-Р17), справа меню игрока (068-Р82; в матче его нет) и звук.
 * page — id активного пункта (`home`, `map`…; другой — никакого); match — состояние «матч»: меню приглушено и не нажимается,
 * справа «Пауза Esc»; pause=false — без паузы (матч окончен, окно поверх держит Esc само, запрос Сюжета 050 №21).
 * firstRun — первый запуск: логотип и звук остаются, переходы и меню игрока убраны, чтобы не уйти посреди создания клуба (067-Р288).
 */
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useNav } from '../../app/nav/useNav';
import type { BackgroundScene } from '../../app/sound/music';
import { artUrl } from '../../art/assets';
import { isScreen } from '../../engine/nav';
import { ru } from '../../i18n/ru';
import { useStageWidth } from '../home/useStageWidth';
import { logoCanGoSplash } from './logo';
import PauseButton from './PauseButton.vue';
import PlayerMenu from './PlayerMenu.vue';
import SoundButton from './SoundButton.vue';
import { useBackgroundSound } from './sound';
import { stageInsetOf } from './stageScale';

const props = withDefaults(defineProps<{ page?: string; match?: boolean; pause?: boolean; firstRun?: boolean; sound?: BackgroundScene | undefined; inset?: number | undefined }>(), { page: '', match: false, pause: true, firstRun: false, sound: undefined, inset: undefined });
defineEmits<{ pause: [] }>();
const route = useRoute();
const router = useRouter();
const stageWidth = useStageWidth();
const effectiveInset = computed(() => (props.inset === undefined ? stageInsetOf(stageWidth.value) : props.inset));
const soundScene = computed<BackgroundScene>(() => props.sound ?? (props.match ? 'match' : 'menu'));
useBackgroundSound(soundScene);

const canGoSplash = computed(() => logoCanGoSplash({ match: props.match, firstRun: props.firstRun, routeName: String(route.name ?? '') }));
const items = Object.entries(ru.frame.menu);
const nav = useNav();
/** Пункт меню идёт через модель навигации (054): вид входа в Путь клуба и счёт входов; ссылка с `href` остаётся для открытия в новой вкладке. */
function go(e: MouseEvent, id: string): void {
  if (props.match || e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0 || !isScreen(id)) return;
  e.preventDefault();
  nav.send({ t: 'menu', item: id });
}

/** Переход по логотипу на титульную заставку `#/` вне активного матча/тура/раунда (072 Т36, Момент 15). */
function goSplash(e: MouseEvent): void {
  if (!canGoSplash.value || e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
  e.preventDefault();
  void router.push('/');
}
</script>

<template>
  <header
    class="kb-top"
    :class="{ match }"
    :style="effectiveInset > 0 ? { paddingLeft: `${10 + effectiveInset}px`, paddingRight: `${8 + effectiveInset}px` } : undefined"
  >
    <a
      v-if="canGoSplash"
      class="logo-link"
      href="#/"
      :title="ru.frame.logoHome"
      :aria-label="ru.frame.logoHome"
      @click="goSplash"
    >
      <img
        class="logo"
        :src="artUrl('logo')"
        :alt="ru.frame.logoAlt"
      >
    </a>
    <img
      v-else
      class="logo"
      :src="artUrl('logo')"
      :alt="ru.frame.logoAlt"
    >
    <nav
      v-if="!firstRun"
      :aria-label="ru.frame.menuLabel"
    >
      <a
        v-for="[id, title] in items"
        :key="id"
        :href="match ? undefined : `#/${id}`"
        :class="{ on: !match && id === page }"
        :aria-current="!match && id === page ? 'page' : undefined"
        @click="go($event, id)"
      >{{ title }}</a>
    </nav>
    <div class="kb-tools">
      <PauseButton
        v-if="match"
        v-show="pause"
        @pause="$emit('pause')"
      />
      <PlayerMenu v-if="!match && !firstRun" />
      <SoundButton />
    </div>
  </header>
</template>
