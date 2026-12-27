<script setup lang="ts">
/**
 * Строка статуса атаки матча (073 Т2, Момент 1): номер строки, двухслойные шарики запаса
 * (голевые мячи из `state.rules` + сейвы вратаря) с живой подписью, предупреждения раскладки/Caps/Numpad
 * и подсказка «Бей пальцем:» (включая разминку).
 */
import { artUrl } from '../../art/assets';
import { reserveTooltipOf, type AttackStatusView } from '../../app/match/statusView';
import { ru } from '../../i18n/ru';

defineProps<{
  line: { n: number; of: number } | null;
  warm: boolean;
  status: AttackStatusView;
  warn?: string | null;
  finger?: string;
}>();

const t = ru.match;
</script>

<template>
  <div
    class="status"
    :class="{ 'status-wide': !warm && status.zone !== 'goal' }"
  >
    <span
      v-if="line"
      class="lines"
    >{{ t.status.line }} <b>{{ line.n }}</b> {{ t.status.of }} {{ line.of }}
      <span
        class="segs"
        :class="{ 'segs-compact': line.of >= 4 }"
      ><i
        v-for="i in line.of"
        :key="i"
        :class="{ on: i < line.n, now: i === line.n }"
      /></span></span>
    <span v-if="warm && !warn">{{ t.status.warm }}</span>
    <span
      v-else-if="!warm"
      class="reserve"
      :class="`zone-${status.zone}`"
      :title="reserveTooltipOf(status)"
    >
      <span class="layer goal-layer"><img
        v-for="(off, i) in status.goalBalls"
        :key="`g-${i}`"
        class="b goal-b"
        :class="{ off }"
        :src="artUrl('ball')"
        alt=""
      ></span>
      <span
        v-if="status.saveBalls.length > 0"
        class="sep"
        aria-hidden="true"
      />
      <span
        v-if="status.saveBalls.length > 0"
        class="layer save-layer"
      ><span
        v-for="(off, i) in status.saveBalls"
        :key="`s-${i}`"
        class="save-dot"
        :class="{ off, danger: !off && status.zone === 'danger' }"
        aria-hidden="true"
      /></span>
      <span
        v-if="!warn"
        class="zone-label"
        :class="status.zone"
      >{{ status.label }}</span>
    </span>
    <span
      v-if="warn"
      class="hint warn-hint layout-hint"
      role="status"
    >{{ warn }}</span>
    <span
      v-else-if="finger"
      class="hint"
    >{{ t.status.finger }} <b>{{ finger }}</b></span>
    <span v-else />
  </div>
</template>

<style scoped>
.status {
  position: absolute;
  left: 50%;
  margin-left: -420px;
  width: 840px;
  top: 438px;
  height: 24px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 15px;
  color: var(--text-muted);
  white-space: nowrap;
}
.status.status-wide {
  margin-left: -480px;
  width: 960px;
  gap: 8px;
}
.status b {
  color: var(--text);
}
.hint {
  flex-shrink: 0;
}
.hint b {
  color: var(--zone-index);
}
.warn-hint {
  color: #ffb4a8;
  font-weight: 800;
}
.lines {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 8px;
}
.segs {
  display: flex;
  gap: 4px;
}
.segs i {
  display: block;
  width: 22px;
  height: 9px;
  border-radius: 5px;
  background: rgb(255 255 255 / 0.2);
}
.segs i.on {
  background: var(--accent);
}
.segs i.now {
  background: none;
  box-shadow: inset 0 0 0 2px var(--accent);
}
.status-wide .segs-compact {
  gap: 3px;
}
.status-wide .segs-compact i {
  width: 15px;
}
.reserve {
  min-width: 0;
  overflow: hidden;
  display: flex;
  align-items: center;
  gap: 6px;
}
.layer {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.b {
  width: 18px;
  height: 18px;
}
.b.off {
  opacity: 0.25;
  filter: grayscale(1);
}
.sep {
  width: 1px;
  height: 14px;
  background: rgb(255 255 255 / 0.28);
  margin: 0 1px;
}
.save-dot {
  width: 13px;
  height: 13px;
  border-radius: 50%;
  box-sizing: border-box;
  background: radial-gradient(circle at 35% 35%, #b2f5ea, #2dd4bf 75%);
  border: 1.5px solid rgb(255 255 255 / 0.75);
  box-shadow: 0 1px 3px rgb(0 0 0 / 0.4);
}
.save-dot.danger {
  background: radial-gradient(circle at 35% 35%, #ffd2cc, #ff6b5f 75%);
  border-color: #fff;
}
.save-dot.off {
  opacity: 0.22;
  filter: grayscale(1);
  box-shadow: none;
}
.zone-label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}
.status-wide .zone-label {
  font-size: 13px;
}
.zone-label.goalLast {
  color: var(--accent);
  font-weight: 700;
  font-size: 13px;
}
.zone-label.save {
  color: #b2f5ea;
}
.zone-label.danger {
  color: #ff9a8b;
  font-weight: 800;
}
.zone-label.concede {
  color: #c9cbe6;
}
</style>
