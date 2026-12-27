<script setup lang="ts">
/**
 * Плашка состояния сеанса (`ok` — нет плашки): «уже играет в другой вкладке», «позови взрослого» и др. — по `status`.
 * Лежит под шапкой и под строкой экрана (`ScreenHead`: 46 + 40 px), не поверх монет и ярлыков (Г.32, 071 Т1); на входных экранах без шапки (`bare`) — как раньше, у самого верха.
 */
import { computed, ref } from 'vue';
import { ru } from '../../i18n/ru';
import EventPlate from '../panel/EventPlate.vue';
import { noticeFor, type ShellStatus } from './status';

const props = defineProps<{ status: ShellStatus; playerName: string; bare?: boolean; breakError?: boolean }>();
const notice = computed(() => noticeFor(props.status, props.playerName, props.breakError === true));
const dismissedKey = ref('');
const keyOf = computed(() => (notice.value ? `${notice.value.status}:${props.playerName}` : ''));
const visible = computed(() => notice.value !== null && !(notice.value.status === 'busy' && dismissedKey.value === keyOf.value));
</script>

<template>
  <EventPlate
    v-if="visible && notice"
    class="session-notice"
    :class="[`is-${notice.status}`, { bare }]"
    :sub="notice.hint"
  >
    {{ notice.text }}
    <button
      v-if="notice.status === 'busy'"
      type="button"
      class="sn-close"
      :aria-label="ru.frame.notice.closeBusy"
      @click="dismissedKey = keyOf"
    >
      ×
    </button>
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
.session-notice.is-busy {
  padding-right: 40px;
}
.sn-close {
  position: absolute;
  top: 8px;
  right: 10px;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: rgb(255 255 255 / 0.14);
  color: var(--text);
  font-size: 17px;
  line-height: 1;
  cursor: pointer;
}
.sn-close:hover {
  background: rgb(255 255 255 / 0.24);
}
.session-notice.bare {
  top: 52px;
}
</style>
