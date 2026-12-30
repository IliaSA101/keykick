<script setup lang="ts">
/**
 * Страница родителя `#/parent` (074-Р7, 075-Р5, Момент 7):
 * верхний переключатель масштаба `[Игрок и его клуб]` ↔ `[Общие: все клубы и браузер]` + `[🛠 Стенд /next/]`,
 * аварийные строки `ParentStuck` в шапке, 4 чисто личные вкладки ребёнка (вкл. одноколоночные копии 1046 px) и самодостаточные «Общие».
 */
import { ref } from 'vue';
import ParentCopies from '../../components/parent/ParentCopies.vue';
import ParentDanger from '../../components/parent/ParentDanger.vue';
import ParentDashboard from '../../components/parent/ParentDashboard.vue';
import ParentFooter from '../../components/parent/ParentFooter.vue';
import ParentLevelTab from '../../components/parent/ParentLevelTab.vue';
import ParentTime from '../../components/parent/ParentTime.vue';
import { ProbeBlock } from '../probe/lazy';
import ParentBin from './ParentBin.vue';
import ParentRemind from './ParentRemind.vue';
import ParentShared from './ParentShared.vue';
import ParentStuck from './ParentStuck.vue';
import { useParentScreen } from './useParentView';
import '../../components/parent/blocks.css';
import './parent.css';

const shared = ref<{ pick: () => void; focusAdd: () => void } | null>(null);
const {
  p, players, order, names, needRemind, deletable, cur, stuck, deviceNote, saveOneNote, ready, rev,
  scope, scopeItems, canAddMore, showProbe, subtabs, activeTab, selectScope, selectTab,
  openFilePicker, openAddPlayer, saveCurrentPlayerFile, playerSub, currentCopyGroup,
  refresh, holds, headerStuckRows, ops, setPreset, stepAttack, methodAttack,
  setVolumePreset, stepVolumeRows, stepVolumePct,
  levelProps, sharedProps, version, next, history, oldUrl,
  player, dash, remindDays, clubName, lessonName, courseKey, course, dayData, timeView,
} = useParentScreen(
  { pickFile: () => { shared.value?.pick(); }, focusAdd: () => { shared.value?.focusAdd(); } },
  Boolean(ProbeBlock),
);
</script>

<template>
  <main class="pa">
    <div class="pa-page">
      <h1>{{ p.title }}</h1>
      <p class="pa-lead">
        {{ p.lead }}
      </p>
      <ParentRemind
        v-if="needRemind"
        :days="remindDays"
        @changed="refresh"
      />
      <ParentStuck
        v-if="headerStuckRows.length > 0"
        :rows="headerStuckRows"
        @load="openFilePicker"
        @changed="refresh"
        @say="(text) => (deviceNote = text)"
      />
      <p
        v-if="deviceNote"
        class="pa-note"
        role="status"
      >
        {{ deviceNote }}
      </p>

      <nav
        class="pa-scopes"
        :aria-label="p.scopes.aria"
      >
        <button
          v-for="item in scopeItems"
          :key="item.id"
          type="button"
          class="pa-scope"
          :class="{ on: scope === item.id, 'pa-scope-probe': item.probe }"
          :aria-pressed="scope === item.id"
          :disabled="item.disabled"
          :data-scope="item.id"
          @click="selectScope(item.id)"
        >
          {{ item.label }}
          <span
            v-if="item.badge > 0"
            class="pa-badge"
          >{{ p.players.bin }} {{ item.badge }}</span>
        </button>
      </nav>

      <template v-if="scope === 'player' && players.length > 0">
        <div
          class="pa-tabs"
          role="tablist"
          :aria-label="p.tabsLabel"
        >
          <button
            v-for="e in players"
            :key="e.pid"
            type="button"
            class="pa-tab"
            :class="{ on: e.pid === cur }"
            role="tab"
            :aria-selected="e.pid === cur"
            @click="cur = e.pid"
          >
            <b>{{ e.name }}</b>
            <small class="pa-tab-sub">{{ playerSub(e) }}</small>
            <small v-if="holds(e.pid)">{{ p.here }}</small>
          </button>
          <button
            v-if="canAddMore"
            type="button"
            class="pa-tab-add"
            data-open-add
            @click="openAddPlayer"
          >
            + {{ p.manage.add }}
          </button>
        </div>

        <nav
          class="pa-subtabs"
          role="tablist"
          :aria-label="p.subtabs.aria"
        >
          <button
            v-for="t in subtabs"
            :key="t"
            type="button"
            class="pa-subtab"
            :class="{ on: activeTab === t, danger: t === 'danger' }"
            role="tab"
            :aria-selected="activeTab === t"
            :data-subtab="t"
            @click="selectTab(t)"
          >
            {{ p.subtabs[t] }}
          </button>
        </nav>

        <div
          v-if="activeTab === 'stats'"
          class="pa-cols"
        >
          <ParentDashboard
            v-if="player && dash"
            :dash="dash"
            :name="player.name"
            :club-name="clubName"
            :lesson-name="lessonName"
          />
          <ParentTime
            v-if="player"
            :view="timeView"
            :name="player.name"
            :has-history="(dayData.history?.length ?? 0) > 0"
          />
        </div>

        <ParentLevelTab
          v-else-if="activeTab === 'level'"
          v-bind="levelProps"
          @set-lesson="(id) => course && player && ops.lesson(player.pid, courseKey, course, id, order)"
          @set-grade="(g) => player && ops.grade(player.pid, g)"
          @set-preset="setPreset"
          @step-rule="stepAttack"
          @method-rule="methodAttack"
          @set-volume-preset="setVolumePreset"
          @step-volume-rows="stepVolumeRows"
          @step-volume-pct="stepVolumePct"
          @rename="(n) => player && ops.rename(player.pid, n)"
        />

        <ParentCopies
          v-else-if="activeTab === 'saves' && player && currentCopyGroup"
          :group="currentCopyGroup"
          :busy="ops.working.value"
          :save-one-note="saveOneNote"
          :copies-note="ops.notes.copies"
          @save-one="saveCurrentPlayerFile"
          @file="ops.copyFile"
          @restore="ops.copyRestore"
          @drop="ops.copyDrop"
          @clear="ops.clearCopies"
        />

        <ParentDanger
          v-else-if="activeTab === 'danger'"
          :player-name="player?.name ?? ''"
          :busy="ops.working.value"
          :players-note="ops.notes.restart"
          @restart="player && ops.restart(player.pid, player.name)"
        >
          <ParentBin
            v-if="ready"
            mode="danger"
            :pid="player?.pid ?? ''"
            :name="player?.name ?? ''"
            :deletable="deletable && player !== undefined"
            :rev="rev"
            @changed="refresh"
            @act="deviceNote = ''"
          />
        </ParentDanger>
      </template>

      <template v-else-if="scope === 'shared'">
        <p
          v-if="ready && players.length === 0 && headerStuckRows.length === 0"
          class="pa-note"
        >
          {{ p.noPlayers }}
        </p>
        <ParentShared
          ref="shared"
          v-bind="sharedProps"
          @changed="refresh"
          @act="deviceNote = ''"
          @add-player="ops.add"
          @set-rest="ops.rest"
          @clear-all-copies="() => ops.clearCopies()"
        />
      </template>

      <component
        :is="ProbeBlock"
        v-else-if="scope === 'probe' && showProbe"
        :pid="player?.pid ?? ''"
        :players-count="players.length + stuck.length"
        :order="order"
        :names="names"
        @changed="refresh"
      />

      <ParentFooter
        :version="version"
        :next="next"
        :old-url="oldUrl"
        :history="history"
      />
    </div>
  </main>
</template>
