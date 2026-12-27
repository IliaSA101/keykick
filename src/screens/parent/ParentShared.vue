<script setup lang="ts">
/**
 * Режим «Общие: все клубы и браузер» (`scope === 'shared'`, 075-Р5, Момент 7):
 * «Файл всех клубов» + «Загрузить файл» (с клубом у тёзок), «Добавить игрока» (работает и при 0 игроков),
 * «Перерыв по таймеру», «Защита от очистки», самодостаточная «Корзина» и «Очистить копии всех игроков».
 */
import { nextTick, ref, watch } from 'vue';
import KeyButton from '../../components/kit/KeyButton.vue';
import ParentBreak from '../../components/parent/ParentBreak.vue';
import ParentPlayers from '../../components/parent/ParentPlayers.vue';
import type { BreakSettings } from '../../engine/break/model';
import { ru } from '../../i18n/ru';
import ParentBin from './ParentBin.vue';
import ParentFile from './ParentFile.vue';
import ParentProtect from './ParentProtect.vue';

const props = defineProps<{
  last: string;
  order: readonly string[];
  playersCount: number;
  restSettings: BreakSettings;
  totalCopies: number;
  ready: boolean;
  rev: number;
  busy: boolean;
  playersNote: string;
  restNote: string;
  copiesAllNote: string;
}>();

const emit = defineEmits<{
  changed: [];
  act: [];
  addPlayer: [name: string, grade: number | null];
  setRest: [settings: BreakSettings];
  clearAllCopies: [];
}>();

const p = ru.parent;
const fileRef = ref<{ pick: () => void } | null>(null);
const playersRef = ref<{ focusAdd: () => void } | null>(null);
const copiesRoot = ref<HTMLElement | null>(null);
const askClearAll = ref(false);
watch(
  () => props.totalCopies,
  (n) => {
    if (n === 0) askClearAll.value = false;
  },
);

async function openClearAll(): Promise<void> {
  askClearAll.value = true;
  await nextTick();
  copiesRoot.value?.querySelector<HTMLElement>('[role="alertdialog"] [data-cancel]')?.focus();
}

function confirmClearAll(): void {
  askClearAll.value = false;
  emit('clearAllCopies');
}

defineExpose({
  pick: (): void => { fileRef.value?.pick(); },
  focusAdd: (): void => { playersRef.value?.focusAdd(); },
});
</script>

<template>
  <div class="pa-cols">
    <div>
      <ParentFile
        ref="fileRef"
        :last="last"
        :order="order"
        @changed="emit('changed')"
      />

      <section
        id="pa-add-player"
        class="pa-blk"
      >
        <h2>{{ p.manage.add }}</h2>
        <ParentPlayers
          ref="playersRef"
          :count="playersCount"
          :busy="busy"
          :note="playersNote"
          @add="(n, g) => emit('addPlayer', n, g)"
        />
      </section>
    </div>

    <div>
      <ParentBreak
        :settings="restSettings"
        :busy="busy"
        @change="(s) => emit('setRest', s)"
      />
      <p
        v-if="restNote"
        class="pa-note"
        role="status"
      >
        {{ restNote }}
      </p>

      <ParentProtect />

      <ParentBin
        v-if="ready"
        mode="shared"
        pid=""
        name=""
        :deletable="false"
        :order="order"
        :rev="rev"
        @changed="emit('changed')"
        @act="emit('act')"
      />

      <section
        id="pa-copies-all"
        ref="copiesRoot"
        class="pa-blk"
        @keydown.esc="askClearAll = false"
      >
        <h2>{{ p.copies.title }}</h2>
        <p class="pa-hint">
          {{ totalCopies > 0 ? p.copies.clearTail : p.copies.none }}
        </p>
        <div
          v-if="totalCopies > 0"
          class="pa-row"
        >
          <KeyButton
            md
            quiet
            class="pa-redline"
            :state="busy ? 'off' : undefined"
            data-copies="clear-all"
            @click="openClearAll"
          >
            {{ p.copies.clearAll }}
          </KeyButton>
        </div>
        <div
          v-if="askClearAll && totalCopies > 0"
          class="pa-flow"
          role="alertdialog"
        >
          <h3>{{ p.copies.clearAsk }}</h3>
          <p>{{ p.copies.clearTail }}</p>
          <div class="pa-row">
            <KeyButton
              md
              class="pa-red"
              :state="busy ? 'off' : undefined"
              data-copies="clear-all-yes"
              @click="confirmClearAll"
            >
              {{ p.copies.clear }}
            </KeyButton>
            <KeyButton
              md
              quiet
              data-cancel
              @click="askClearAll = false"
            >
              {{ ru.start.club.cancel }}
            </KeyButton>
          </div>
        </div>
        <p
          v-if="copiesAllNote"
          class="pa-note"
          role="status"
        >
          {{ copiesAllNote }}
        </p>
      </section>
    </div>
  </div>
</template>
