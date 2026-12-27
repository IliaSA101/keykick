<script setup lang="ts">
/**
 * Карточка профиля игрока на экране «Кто играет?» `#/who` (072 Т52, принятый макет П16 `Э9.05–08`).
 * Показывает объёмную футболку `<ShirtView>` со спины (фамилия и номер), круглый аватар тренера,
 * имя игрока, бейдж «играет сейчас», название клуба, урок Двора и 3D-звезду `<StarIcon>`.
 */
import type { PlayerCard } from '../../app/players/cards';
import { artUrl } from '../../art/assets';
import ShirtView from '../../components/club/ShirtView.vue';
import StarIcon from '../../components/kit/StarIcon.vue';
import { ru } from '../../i18n/ru';

defineProps<{
  card: PlayerCard;
  active: boolean;
  disabled?: boolean;
}>();

defineEmits<{ pick: [pid: string] }>();
</script>

<template>
  <button
    type="button"
    class="who-card"
    :class="{ active }"
    :disabled="disabled"
    :data-pid="card.pid"
    @click="$emit('pick', card.pid)"
  >
    <div class="who-visual">
      <ShirtView
        class="who-shirt"
        :kit="card.look.kit"
        :deco="card.look.deco"
        :back="card.back"
        :label="`${ru.players.shirtAlt} «${card.clubName || card.name}»`"
      />
      <img
        class="who-coach"
        :src="artUrl(card.coachAvatar)"
        :alt="card.coachName"
      >
    </div>
    <div class="who-info">
      <div class="who-top">
        <div class="who-name">
          {{ card.name }}
        </div>
        <span
          v-if="active"
          class="who-badge-ok"
        >{{ ru.players.playingNow }}</span>
      </div>
      <div
        class="who-club"
        :class="{ empty: !card.clubName }"
      >
        {{ card.clubName ? `«${card.clubName}»` : ru.players.noClub }}
      </div>
      <div class="who-progress">
        <span>{{ ru.league.names.yard }} · {{ ru.path.lessonForms.one }} {{ card.lessonNo }}</span>
        <span
          class="who-dot"
          aria-hidden="true"
        >·</span>
        <span class="who-gold">
          <StarIcon :size="15" />
          {{ card.stars }}/{{ card.maxStars }}
        </span>
      </div>
    </div>
  </button>
</template>

<style scoped>
.who-card {
  width: 100%;
  padding: 12px 16px;
  border-radius: 15px;
  background: rgb(34 34 88 / 0.94);
  border: 1.5px solid rgb(164 174 238 / 0.34);
  color: var(--text);
  font-family: inherit;
  text-align: left;
  display: flex;
  align-items: center;
  gap: 16px;
  min-height: 132px;
  box-sizing: border-box;
  cursor: pointer;
  transition: border-color 120ms ease-out, background-color 120ms ease-out, transform 120ms ease-out;
}
.who-card.active {
  border: 2px solid #ffffff;
  background: rgb(44 48 120 / 0.96);
  box-shadow: 0 10px 26px rgb(6 7 28 / 0.48);
}
.who-card:hover:not(:disabled) {
  border-color: #ffffff;
  background: rgb(48 52 128 / 0.96);
  transform: translateY(-1px);
}
.who-card:focus-visible {
  outline: 3px solid var(--text);
  outline-offset: 2px;
}
.who-card:disabled {
  opacity: 0.7;
  cursor: wait;
}
.who-visual {
  position: relative;
  width: 114px;
  height: 108px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: flex-start;
}
.who-shirt {
  width: 98px;
  height: 98px;
  filter: drop-shadow(0 6px 12px rgb(0 0 0 / 0.52));
}
.who-coach {
  position: absolute;
  right: -4px;
  bottom: -4px;
  width: 38px;
  height: 38px;
  border-radius: 50%;
  object-fit: cover;
  border: 2px solid #ffffff;
  background: #1a1c45;
  box-shadow: 0 3px 10px rgb(0 0 0 / 0.55);
}
.who-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.who-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.who-name {
  font-size: 22px;
  font-weight: 800;
  color: #ffffff;
  line-height: 1.15;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.who-club {
  font-size: 15px;
  font-weight: 700;
  color: #c8cef5;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.who-club.empty {
  color: var(--text-muted);
  font-weight: 600;
  font-style: italic;
}
.who-progress {
  margin-top: 4px;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 14px;
  font-weight: 700;
  color: var(--text-muted);
}
.who-dot {
  opacity: 0.55;
}
.who-gold {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--accent);
  font-weight: 800;
}
.who-badge-ok {
  padding: 3px 9px;
  border-radius: 999px;
  background: #22a855;
  color: #ffffff;
  font-size: 11px;
  font-weight: 800;
  white-space: nowrap;
  flex-shrink: 0;
}
</style>
