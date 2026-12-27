<script setup lang="ts">
/** Выгрузка общего отчёта из родительской оснастки /next/ (069 Т3); файл остаётся на компьютере. */
import { ref } from 'vue';
import { downloadReport } from '../../app/report/collect';
import KeyButton from '../../components/kit/KeyButton.vue';
import { probe as t } from '../../i18n/ru/probe';

const busy = ref(false);
const savedAs = ref('');
const failed = ref(false);

async function save(): Promise<void> {
  if (busy.value) return;
  busy.value = true;
  failed.value = false;
  try {
    const out = await downloadReport();
    if (out.ok) savedAs.value = out.name;
    else failed.value = true;
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="pa-row">
    <KeyButton
      md
      quiet
      :state="busy ? 'off' : undefined"
      data-probe="report"
      @click="save"
    >
      {{ t.report.export }}
    </KeyButton>
  </div>
  <p
    v-if="savedAs || failed"
    class="pa-note"
    :class="{ 'pr-bad': failed }"
    role="status"
  >
    {{ failed ? t.report.failed : `${t.report.saved} ${savedAs}` }}
  </p>
</template>
