<script setup lang="ts">
/**
 * Адрес `/club` (071-Р4, 068-Р109): размытый двор Дома и то же окно «Клуб» (`ClubWindow`), что поверх остальных экранов (`?win=club`).
 * Меню «Клуб» с экранов Двора открывает окно поверх текущего экрана, а не этот адрес; он остаётся для старых ссылок и закладок
 * и для экранов вне меню (Школа, Лавка…). Закрыть (Esc) — домой.
 */
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import { useHomeInput } from '../../app/home/useHomeInput';
import HomeBackdrop from '../../components/home/HomeBackdrop.vue';
import { clubDef, type Club } from '../../engine/club/section';
import ClubWindow from './ClubWindow.vue';

const router = useRouter();
const { input, data } = useHomeInput();
const club = computed<Club>(() => data<Club>('club', clubDef.empty()));
</script>

<template>
  <main class="club">
    <HomeBackdrop
      v-if="input"
      mode="scene"
      :input="input"
      :kit="club.kit"
    />
    <ClubWindow @close="router.push('/home')" />
  </main>
</template>

<style scoped>
.club {
  position: absolute;
  inset: 0;
}
</style>
