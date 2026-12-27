<script setup lang="ts">
/**
 * Личная красная «Опасная зона» (`?tab=danger`, 074-Р7, 075-Р5):
 * только действия над выбранным ребёнком — «Начать заново: <Имя>» (с подтверждением именем)
 * и «Удалить игрока в корзину» (через слот). Без дубля очистки копий и без общей корзины.
 */
import { computed, nextTick, ref, watch } from 'vue';
import { normalizePlayerName } from '../../engine/players/name';
import { ru } from '../../i18n/ru';
import KeyButton from '../kit/KeyButton.vue';

const props = withDefaults(
  defineProps<{
    playerName: string;
    busy?: boolean;
    playersNote?: string;
  }>(),
  { playersNote: '' },
);
const emit = defineEmits<{ restart: [] }>();

const p = ru.parent;
const askRestart = ref(false);
const typed = ref('');
const root = ref<HTMLElement | null>(null);
watch(() => props.playerName, () => {
  askRestart.value = false;
  typed.value = '';
});

const same = (a: string, b: string): boolean => (normalizePlayerName(a) ?? '').toLowerCase() === (normalizePlayerName(b) ?? '').toLowerCase();
const restartConfirmed = computed(() => props.playerName !== '' && same(typed.value, props.playerName));

async function openRestart(): Promise<void> {
  askRestart.value = true;
  typed.value = '';
  await nextTick();
  root.value?.querySelector<HTMLElement>('[role="alertdialog"] [data-cancel]')?.focus();
}

function close(): void {
  askRestart.value = false;
  typed.value = '';
}

function confirmRestart(): void {
  if (!restartConfirmed.value || props.busy === true) return;
  close();
  emit('restart');
}
</script>

<template>
  <section
    id="pa-danger"
    ref="root"
    class="pa-blk pa-danger"
    @keydown.esc="close"
  >
    <h2>{{ p.subtabs.danger }}</h2>
    <p class="pa-hint">
      {{ p.danger.lead }}
    </p>

    <div
      v-if="playerName !== ''"
      class="pa-danger-sub"
    >
      <div class="pa-row">
        <KeyButton
          md
          quiet
          class="pa-redline"
          data-opens="restart"
          @click="openRestart"
        >
          {{ p.players.stuck.restartAsk }} {{ playerName }}
        </KeyButton>
      </div>
      <p class="pa-hint">
        {{ p.manage.restartHead }} <b>{{ playerName }}</b> {{ p.manage.restartTail }}
      </p>
      <div
        v-if="askRestart"
        class="pa-flow"
        role="alertdialog"
      >
        <h3>{{ p.players.stuck.restartAsk }} {{ playerName }}?</h3>
        <p>{{ p.players.stuck.keep }}</p>
        <label class="pa-fld">
          <span class="pa-hint">{{ p.manage.restartLabel }}</span>
          <input
            v-model="typed"
            type="text"
            autocomplete="off"
            @keydown.enter="confirmRestart"
          >
        </label>
        <div class="pa-row">
          <KeyButton
            md
            class="pa-red"
            :state="restartConfirmed && !busy ? undefined : 'off'"
            @click="confirmRestart"
          >
            {{ p.players.stuck.restart }}
          </KeyButton>
          <KeyButton
            md
            quiet
            data-cancel
            @click="close"
          >
            {{ ru.start.club.cancel }}
          </KeyButton>
        </div>
      </div>
      <p
        v-if="playersNote"
        class="pa-note"
        role="status"
      >
        {{ playersNote }}
      </p>
    </div>

    <slot />
  </section>
</template>
