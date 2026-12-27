<script setup lang="ts">
/**
 * Окна оболочки поверх экрана меню (071-Р2, Р3): ключ `?win=` текущего адреса — «Лист лиги» на Доме, Пути, Карте и в Кубке одно и то же окно.
 * Окно не знает, над каким экраном стоит: закрыть — убрать ключ из адреса, экран остаётся тем же. Стоит в `App.vue` рядом с `SystemWindows`
 * и в стенде кадров. «Клуб» (`?win=club`, 071 Т3) — то же окно, что на адресе `/club`.
 */
import { useHeadWin } from '../../app/head/windows';
import ClubWindow from '../club/ClubWindow.vue';
import LeagueSheet from './LeagueSheet.vue';

const { win, close } = useHeadWin();
</script>

<template>
  <LeagueSheet
    v-if="win === 'sheet'"
    @close="close"
  />
  <ClubWindow
    v-else-if="win === 'club'"
    @close="close"
  />
</template>
