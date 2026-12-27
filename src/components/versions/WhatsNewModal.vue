<script setup lang="ts">
/**
 * Единое окно «Что нового» (072 Т36, Момент 17, принятый макет Э9.03).
 * В шапке `#head` — системная кнопка `Закрыть · Esc` (Момент 5), внизу справа — `Понятно · Enter`.
 * Используется при клике на чип версии / «Что нового» на заставке `#/`, из `PlayerMenu.vue` и при автопоказе по `010-Р4`.
 */
import { computed } from 'vue';
import { splitNewsLine } from '../../engine/versions/news';
import { ru } from '../../i18n/ru';
import KeyButton from '../kit/KeyButton.vue';
import KitModal from '../panel/KitModal.vue';
import { ENTER_DELAY } from '../panel/focusCycle';

const props = defineProps<{
  version: string;
  lines: readonly string[];
}>();
const emit = defineEmits<{ close: [] }>();

const versionLabel = computed(() => ru.system.whatsNew.version.replace('{ver}', props.version));
const title = computed(() => ru.system.whatsNew.title.replace('{version}', versionLabel.value));
const items = computed(() => props.lines.map((line) => ({ raw: line, ...splitNewsLine(line) })));
</script>

<template>
  <KitModal
    left
    :title="title"
    :lead="ru.system.whatsNew.lead"
    :width="660"
    :top="112"
    :enter-delay="ENTER_DELAY"
    dim-color="rgb(10 9 32 / 0.8)"
    @close="emit('close')"
  >
    <template #head>
      <KeyButton
        quiet
        :sub="ru.kit.esc"
        @click="emit('close')"
      >
        {{ ru.kit.close }}
      </KeyButton>
    </template>

    <ul class="wn-list">
      <li
        v-for="item in items"
        :key="item.raw"
      >
        <strong v-if="item.head">{{ item.head }}</strong>
        <template v-if="item.head">
          {{ ' ' }}
        </template>
        <span>{{ item.body }}</span>
      </li>
    </ul>

    <div class="wn-foot">
      <KeyButton
        primary
        :sub="ru.kit.enter"
        @click="emit('close')"
      >
        {{ ru.home.buildingClose }}
      </KeyButton>
    </div>
  </KitModal>
</template>

<style scoped>
.wn-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.wn-list li {
  padding: 9px 12px;
  border-radius: 10px;
  background: rgb(34 34 88 / 0.94);
  border: 1px solid rgb(164 174 238 / 0.34);
  font-size: 14px;
  line-height: 1.38;
  color: var(--text);
}
.wn-list strong {
  color: var(--accent);
}
.wn-foot {
  display: flex;
  justify-content: flex-end;
  margin-top: 4px;
}
</style>
