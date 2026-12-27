<script setup lang="ts">
/**
 * Интерактивная плитка награды в сетке `3×3` экрана «Награды Двора» `#/awards` (073 Т5, Момент 4):
 * кликабельная (`.sc-tile`, `.is-selected`), показывает значок порога, крупное превью, название, место и статус.
 */
import type { RewardTile } from '../../app/head/rewards';
import StarIcon from '../../components/kit/StarIcon.vue';
import StarText from '../../components/kit/StarText.vue';
import type { ClubKit } from '../../engine/club/section';
import RewardThumb from './RewardThumb.vue';

defineProps<{
  tile: RewardTile;
  kit: ClubKit;
  back?: { name: string; number: number } | undefined;
  selected?: boolean;
}>();
defineEmits<{ select: [] }>();
</script>

<template>
  <button
    type="button"
    class="tile sc-tile"
    :class="[tile.mode, { 'is-selected': selected }]"
    :aria-pressed="selected ? 'true' : 'false'"
    :data-reward="`${tile.scale}-${tile.id}`"
    @click="$emit('select')"
  >
    <span
      class="badge"
      :class="tile.scale"
    >
      <StarIcon
        v-if="tile.scale === 'stars'"
        :size="14"
      />
      <svg
        v-else
        class="crowd"
        viewBox="0 0 16 16"
        aria-hidden="true"
      ><circle
        cx="5.5"
        cy="5.2"
        r="2.3"
        fill="currentColor"
      /><path
        d="M1.5 13c0-2.2 1.8-3.8 4-3.8s4 1.6 4 3.8"
        fill="currentColor"
      /><circle
        cx="11.2"
        cy="6"
        r="1.9"
        fill="currentColor"
      /><path
        d="M9.6 9.5c.5-.2 1-.3 1.6-.3 1.9 0 3.3 1.3 3.3 3.3v.5h-4.1"
        fill="currentColor"
      /></svg>{{ tile.badge }}
    </span>
    <div class="pic">
      <RewardThumb
        :thumb="tile.thumb"
        :kit="kit"
        :back="back"
      />
    </div>
    <div class="name">
      {{ tile.name }}
    </div>
    <div class="where">
      <StarText
        :text="tile.where"
        :size="12"
      />
    </div>
    <div class="state">
      <StarText
        :text="tile.foot"
        :size="12"
      />
    </div>
  </button>
</template>

<style scoped>
.tile {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  min-height: 0;
  padding: 6px 8px;
  border-radius: 12px;
  background: #1a1c45;
  border: 1.5px solid #2b2f72;
  box-sizing: border-box;
  text-align: left;
  font: inherit;
  color: inherit;
}
.tile.done { border-color: #5fae7d; background: #1b2848; }
.tile.focus { background: #222660; border-color: rgb(255 255 255 / 0.22); }
.tile.locked { opacity: 0.92; }
.tile.is-selected { background: #282c6e; opacity: 1; }
.badge {
  position: absolute;
  left: 11px;
  top: 11px;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgb(14 16 44 / 0.9);
  color: var(--accent);
  font-size: 11.5px;
  font-weight: 800;
  line-height: 1.3;
}
.badge.fans { background: rgb(16 74 96 / 0.94); color: #d8f5ff; border: 1px solid rgb(132 224 245 / 0.48); }
.crowd { width: 12px; height: 12px; flex: none; }
.pic {
  flex: 1;
  min-height: 54px;
  border-radius: 9px;
  overflow: hidden;
  background: radial-gradient(ellipse at 50% 45%, #252862, #11122c 76%);
}
.tile.locked:not(.is-selected) .pic { filter: grayscale(0.7) brightness(0.8); opacity: 0.9; }
.name { margin-top: 3px; font-size: 13px; font-weight: 800; color: #fff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.where { font-size: 11.5px; color: #c8d0f2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.state { padding-top: 1px; font-size: 11.5px; font-weight: 800; color: #ced6f7; }
.tile.done .state { color: #8ef0ae; }
.tile.focus .state { color: var(--accent); }
</style>
