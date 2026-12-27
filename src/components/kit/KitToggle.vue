<script setup lang="ts">
/** Переключатель со значком звука — `toggle` из kit.mjs. Состояние снаружи (`on`), щелчок или Enter — `toggle`. `full` — строка на всю ширину с тумблером справа (меню звука). */
import SoundIcon from './SoundIcon.vue';

defineProps<{ on: boolean; full?: boolean }>();
defineEmits<{ toggle: [] }>();
</script>

<template>
  <button
    type="button"
    class="toggle"
    :class="{ off: !on, full }"
    role="switch"
    :aria-checked="on"
    @click="$emit('toggle')"
  >
    <span class="toggle-lead">
      <span class="ic"><SoundIcon :on="on" /></span>
      <span><slot /></span>
    </span>
    <i />
  </button>
</template>

<style scoped>
.toggle {
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font-family: inherit;
  cursor: pointer;
  text-align: left;
}
.ic {
  display: grid;
  width: 22px;
  height: 22px;
}
</style>
