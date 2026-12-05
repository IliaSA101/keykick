<script setup lang="ts">
/** Оболочка: сцена-масштаб, шапка, окно маршрута, плашка сеанса, служебные окна (обновление, квота). Входные экраны (`meta.bare`) — без обычной шапки; у первого запуска — только логотип и звук (067-Р288). */
import { computed } from 'vue';
import { RouterView, useRoute } from 'vue-router';
import { useBreakInput } from './app/break/input';
import { useSession } from './app/save/session';
import HeadWindows from './screens/head/HeadWindows.vue';
import SessionNotice from './components/shell/SessionNotice.vue';
import ShellHeader from './components/shell/ShellHeader.vue';
import { useHeaderInset } from './components/home/useStageWidth';
import StageScale from './components/shell/StageScale.vue';
import SystemWindows from './screens/system/SystemWindows.vue';

const route = useRoute();
const session = useSession();
useBreakInput(session);
const bare = computed(() => route.meta.bare === true);
const firstRun = computed(() => route.meta.firstRun === true);
const headerInset = useHeaderInset(() => String(route.name ?? ''));
const name = computed(() => (session.player.value.kind === 'ok' ? session.player.value.env.name : ''));
</script>

<template>
  <StageScale>
    <ShellHeader
      v-if="!bare || firstRun"
      :first-run="firstRun"
      :inset="headerInset"
      :page="route.query.win === 'club' ? 'club' : String(route.meta.menu ?? route.name ?? '')"
    />
    <RouterView />
    <SessionNotice
      :status="session.status.value"
      :player-name="name"
      :bare="bare"
      :break-error="session.breakError.value !== null"
    />
    <HeadWindows v-if="!firstRun" />
    <SystemWindows />
  </StageScale>
</template>
