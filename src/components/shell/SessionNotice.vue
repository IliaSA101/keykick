<script setup lang="ts">
/**
 * Плашка состояния сеанса (`ok` — нет плашки): «уже играет в другой вкладке», «позови взрослого» и др. — по `status`.
 * Лежит под шапкой и под строкой экрана (`ScreenHead`: 46 + 40 px), не поверх монет и ярлыков (Г.32, 071 Т1); на входных экранах без шапки (`bare`) — как раньше, у самого верха.
 */
import { computed } from 'vue';
import EventPlate from '../panel/EventPlate.vue';
import { noticeFor, type ShellStatus } from './status';

const props = defineProps<{ status: ShellStatus; playerName: string; bare?: boolean; breakError?: boolean }>();
const notice = computed(() => noticeFor(props.status, props.playerName, props.breakError === true));
</script>

<template>
  <EventPlate
    v-if="notice"
    class="session-notice"
    :class="[`is-${notice.status}`, { bare }]"
    :sub="notice.hint"
  >
    {{ notice.text }}
  </EventPlate>
</template>

<style scoped>
.session-notice {
  left: 50%;
  top: 92px;
  z-index: 25;
  max-width: 640px;
  transform: translateX(-50%);
  text-align: center;
}
.session-notice.bare {
  top: 52px;
}
</style>
