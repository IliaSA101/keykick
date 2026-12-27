<script setup lang="ts">
/**
 * Кнопки итога игры на интерес (067-Р221; 074 Момент 21): «Ещё раз · Enter» (без суточного лимита) и «На Базу · Esc».
 */
import KeyButton from '../../components/kit/KeyButton.vue';
import { ru } from '../../i18n/ru';

defineEmits<{ again: []; out: [] }>();
</script>

<template>
  <KeyButton
    primary
    md
    :sub="ru.kit.enter"
    @click="$emit('again')"
  >
    {{ ru.match.again }}
  </KeyButton>
  <KeyButton
    quiet
    md
    :sub="ru.kit.esc"
    @click="$emit('out')"
  >
    {{ ru.learn.end.base }}
  </KeyButton>
</template>
