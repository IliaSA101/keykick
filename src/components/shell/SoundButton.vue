<script setup lang="ts">
/**
 * Кнопка звука в шапке — `soundBtn` из kit.mjs. Открывает меню настроек (071-Р16), сама больше не переключает звук.
 * `show` — показ состояния без меню на листе сверки; выключенный звук — с крестиком и красной каймой (слово владельца 09.11).
 */
import { computed, ref } from 'vue';
import { ru } from '../../i18n/ru';
import SoundIcon from '../kit/SoundIcon.vue';
import SoundMenu from './SoundMenu.vue';
import { soundOn } from './sound';
import { usePopover } from '../kit/usePopover';

const props = defineProps<{ show?: 'on' | 'off' }>();
const on = computed(() => (props.show ? props.show === 'on' : soundOn.value));
const label = computed(() => (on.value ? ru.sound.openOn : ru.sound.openOff));
const root = ref<HTMLElement | null>(null);
const button = ref<HTMLButtonElement | null>(null);
const { open, onFocusOut } = usePopover(root, button);
function click(): void {
  if (!props.show) open.value = !open.value;
}
</script>

<template>
  <div
    ref="root"
    class="kb-sound"
    @focusout="onFocusOut"
  >
    <button
      ref="button"
      type="button"
      class="kb-snd"
      :class="{ off: !on }"
      :title="label"
      :aria-label="label"
      :aria-haspopup="show ? undefined : true"
      :aria-expanded="show ? undefined : open"
      @click="click"
    >
      <SoundIcon :on="on" />
    </button>
    <SoundMenu v-if="open && !show" />
  </div>
</template>

<style scoped>
.kb-sound {
  position: relative;
}
.kb-snd {
  padding: 0;
  color: var(--text);
  cursor: pointer;
}
.kb-snd:focus-visible {
  outline: 3px solid var(--text);
  outline-offset: 2px;
}
</style>
