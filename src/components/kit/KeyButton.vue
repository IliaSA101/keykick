<script setup lang="ts">
/** Кнопка-клавиша ЭБ (`btn` в tools/mock-kit/kit.mjs): главная одна на экран, тихая, размер md; состояния — классы или живые :hover/:active. */
const props = defineProps<{
  primary?: boolean;
  quiet?: boolean;
  md?: boolean;
  /** Клавиша под текстом («Enter», «Esc»). */
  sub?: string;
  /** Показ состояния без мыши (лист сверки); 'off' — ещё и disabled. */
  state?: 'hover' | 'down' | 'off' | undefined;
  /** Переход в матч идёт: кнопка заблокирована, внутри компактный индикатор загрузки (Момент 20). */
  loading?: boolean;
}>();
defineEmits<{ click: [event: MouseEvent] }>();
const close = (): boolean => props.quiet === true && props.sub === 'Esc';
</script>

<template>
  <button
    type="button"
    class="key-btn"
    :class="[{ primary, quiet, md, close: close(), loading }, state]"
    :disabled="state === 'off' || loading"
    :aria-busy="loading || undefined"
    @click="$emit('click', $event)"
  >
    <span
      v-if="loading"
      class="kb-loading"
    ><i
      class="kb-spin"
      aria-hidden="true"
    /><slot /></span>
    <template v-else>
      <slot /><small v-if="sub || $slots.sub"><slot name="sub">{{ sub }}</slot></small>
    </template>
  </button>
</template>
