<script setup lang="ts">
/**
 * Карточка активного игрока (или приветствие чистого устройства) и кнопки действий на заставке `#/` (П17 `Э9.01–02`).
 * Вынесено из `SplashScreen.vue` для соблюдения лимита строк и стилей (072 Т52, Ц4.1).
 * Вместо сырой `★` используется объёмный 3D-компонент `<StarIcon>`.
 */
import type { PlayerCard } from '../../app/players/cards';
import ShirtView from '../../components/club/ShirtView.vue';
import KeyButton from '../../components/kit/KeyButton.vue';
import StarIcon from '../../components/kit/StarIcon.vue';
import { ru } from '../../i18n/ru';

defineProps<{
  active: PlayerCard | null;
  fromV1: boolean;
  busy: boolean;
  oldUrl: string;
}>();

defineEmits<{
  play: [];
  swap: [];
  startNew: [];
  loadLost: [];
  openNews: [];
}>();
</script>

<template>
  <template v-if="active !== null">
    <div class="w3-pill">
      <div class="w3-shirt-wrap">
        <ShirtView
          class="w3-shirt-img"
          :kit="active.look.kit"
          :deco="active.look.deco"
          :label="active.clubName || active.name"
        />
      </div>
      <div class="w3-pill-meta">
        <div class="w3-pill-lbl">
          {{ ru.start.splash.activeLabel }}
        </div>
        <div class="w3-pill-name">
          {{ active.name }} · {{ ru.league.names.yard }}
        </div>
        <div class="w3-pill-sub">
          <span v-if="active.clubName">«{{ active.clubName }}»</span>
          <span class="w3-gold">
            <StarIcon :size="15" />
            {{ active.stars }}&nbsp;/&nbsp;{{ active.maxStars }}
          </span>
        </div>
      </div>
      <button
        type="button"
        class="w3-btn-quiet"
        @click="$emit('swap')"
      >
        {{ ru.club.swap.go }}
      </button>
    </div>

    <div class="w3-acts">
      <KeyButton
        class="w3-cta"
        primary
        :disabled="busy"
        :sub="ru.kit.enter"
        @click="$emit('play')"
      >
        {{ ru.start.splash.play }}
      </KeyButton>
      <div class="w3-subrow">
        <button
          type="button"
          class="w3-btn-quiet"
          @click="$emit('openNews')"
        >
          {{ ru.frame.footer.news }}
        </button>
        <a
          class="w3-btn-quiet"
          :href="oldUrl"
        >{{ ru.start.splash.oldVersion }}</a>
      </div>
    </div>
  </template>

  <template v-else>
    <div class="w3-pill w3-welcome">
      <div class="w3-pill-meta">
        <div class="w3-pill-name">
          {{ ru.start.fresh.title }}
        </div>
        <div class="w3-pill-sub">
          {{ fromV1 ? ru.start.fresh.lead : ru.start.fresh.leadNew }}
        </div>
      </div>
    </div>

    <div class="w3-acts">
      <KeyButton
        class="w3-cta"
        primary
        :sub="ru.kit.enter"
        @click="$emit('startNew')"
      >
        {{ ru.start.fresh.go }}
      </KeyButton>
      <div class="w3-subrow">
        <button
          type="button"
          class="w3-btn-quiet"
          @click="$emit('openNews')"
        >
          {{ ru.frame.footer.news }}
        </button>
        <button
          type="button"
          class="w3-btn-quiet"
          @click="$emit('loadLost')"
        >
          {{ ru.start.lost.title }}
        </button>
      </div>
      <a
        v-if="fromV1"
        class="w3-btn-quiet w3-v1-link"
        :href="oldUrl"
      >{{ ru.start.splash.oldVersion }}</a>
    </div>
  </template>
</template>

<style scoped>
.w3-pill {
  width: 100%;
  padding: 10px 14px;
  border-radius: 14px;
  background: rgb(16 18 52 / 0.78);
  border: 1px solid rgb(255 255 255 / 0.22);
  display: flex;
  align-items: center;
  gap: 12px;
}
.w3-welcome {
  padding: 14px 16px;
}
.w3-shirt-wrap {
  width: 74px;
  height: 74px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}
.w3-shirt-img {
  width: 74px;
  height: 74px;
  filter: drop-shadow(0 5px 10px rgb(0 0 0 / 0.45));
}
.w3-pill-meta {
  flex: 1;
  min-width: 0;
}
.w3-pill-lbl {
  font-size: 11px;
  color: var(--text-muted);
  text-transform: uppercase;
  letter-spacing: 0.05em;
  font-weight: 700;
}
.w3-pill-name {
  margin-top: 2px;
  font-size: 18px;
  font-weight: 800;
  color: #ffffff;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.w3-pill-sub {
  margin-top: 3px;
  font-size: 13px;
  color: var(--text-muted);
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.w3-gold {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--accent);
  font-weight: 800;
}
.w3-acts {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.w3-cta {
  width: 100%;
  min-height: 58px;
  gap: 3px;
  padding: 10px 24px 9px;
  font-size: 23px;
}
.w3-subrow {
  display: flex;
  gap: 10px;
  width: 100%;
}
.w3-btn-quiet {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 8px 14px;
  min-height: 38px;
  border-radius: 10px;
  border: 1.5px solid rgb(184 202 246 / 0.52);
  background: rgb(21 20 58 / 0.85);
  color: var(--text);
  font-family: inherit;
  font-size: 14px;
  font-weight: 700;
  text-decoration: none;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 120ms ease, border-color 120ms ease, box-shadow 120ms ease;
}
@media (hover: hover) {
  .w3-btn-quiet:hover {
    background: rgb(42 46 112 / 0.94);
    border-color: #ffffff;
    box-shadow: 0 0 12px 2px rgb(255 246 224 / 0.3);
  }
}
.w3-btn-quiet:focus-visible {
  outline: 3px solid var(--text);
  outline-offset: 2px;
}
.w3-subrow .w3-btn-quiet {
  flex: 1;
}
.w3-v1-link {
  width: 100%;
}
</style>
