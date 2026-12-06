<script setup lang="ts">
import { selectedPickRow, type PickRow } from './pickRow';
/**
 * Выбор из списка — `.panel.pop.tail.pickcard` (карточка уроков двора на карте, Ц2.6): шапка с названием и «Закрыть Esc»,
 * строки фиксированной высоты (название + компактный подзаголовок | звёзды), выбранная — с белой рамкой, двойной щелчок
 * запускает урок; внизу стабильный подвал `.pick-foot` (подсказка клавиш + единая кнопка «▶ играть»). Место — style снаружи.
 */
import { computed } from 'vue';
import { ru } from '../../i18n/ru';
import KeyButton from '../kit/KeyButton.vue';
import KitChip from '../kit/KitChip.vue';
import KitTag from '../kit/KitTag.vue';

const props = defineProps<{ title: string; sub: string; rows: PickRow[]; hint: string; /** Итог пройденного двора («на ★★★: 0 из 3 уроков»): ★★★ — на светлой плашке (ТАБУ 11.11). */ sum?: string }>();
defineEmits<{ close: []; /** Щелчок по строке: выбрать (то же, что стрелки). */ pick: [n: number]; /** «▶ играть» в подвале или двойной щелчок по строке: то же, что Enter на Карте. */ play: [n: number] }>();
const sumParts = computed(() => (props.sum ?? '').split(/(★+)/).filter((p) => p !== ''));
const selected = computed(() => selectedPickRow(props.rows));
</script>

<template>
  <div class="card panel pop tail pickcard">
    <div class="ph">
      <p class="lk">
        <span class="line">{{ title }}</span>
        <span class="line sub">{{ sub }}</span>
        <span
          v-if="sum"
          class="line"
        ><span class="ysum"><template
          v-for="(p, i) in sumParts"
          :key="i"
        ><span
          v-if="p.startsWith('★')"
          class="sp"
        >{{ p }}</span><template v-else>{{ p }}</template></template></span></span>
      </p>
      <KeyButton
        quiet
        md
        :sub="ru.kit.esc"
        @click="$emit('close')"
      >
        {{ ru.kit.close }}
      </KeyButton>
    </div>
    <div
      v-for="(row, i) in rows"
      :key="row.name"
      class="lrow"
      :class="[row.state, { sel: row.sel }]"
      :title="row.state !== 'cur' ? ru.map.pickReplay : undefined"
      @click="$emit('pick', row.n ?? i)"
      @dblclick="$emit('play', row.n ?? i)"
    >
      <span class="ln">
        <span class="line">{{ row.name }} <i
          v-if="row.state === 'ring'"
          class="ring-ic"
          aria-hidden="true"
        >★</i></span>
        <span class="line"><span class="ln-sub">
          <span class="sub-txt">{{ row.sub }}</span>
          <KitTag
            v-if="row.tag"
            kind="nt"
          >{{ row.tag }}</KitTag>
          <KitChip
            v-if="row.today"
            sm
            on
            @click="$emit('pick', row.n ?? i)"
          >{{ row.today }}</KitChip>
          <span
            v-if="row.mode"
            class="mode"
          >{{ row.mode }}</span>
        </span></span>
      </span>
      <b><span
        v-if="row.state !== 'cur' && !row.sel"
        class="replay-ic"
        aria-hidden="true"
      >↺</span>{{ row.stars }}</b>
    </div>
    <div class="pick-foot">
      <p class="hint">
        {{ hint }}
      </p>
      <KeyButton
        v-if="selected?.row.play"
        primary
        md
        @click="$emit('play', selected.key)"
      >
        ▶ {{ selected.row.play }}
      </KeyButton>
    </div>
  </div>
</template>

<style scoped>
.lrow {
  cursor: pointer;
}
.line {
  display: block;
  white-space: nowrap;
}
.line.sub {
  font-size: 13px;
  color: var(--text-muted);
}
</style>
