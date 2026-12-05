<script setup lang="ts">
/**
 * Строка тренера в карточке итога (068 Т8, Э6.38–Э6.42, ЭБ.27): лицо в круге и речь на кремовой бумаге — совет или «пальцы устали».
 * Тренер — выбранный в «Клубе» (`useCoach`, 071 Т2). Только показ готового текста; стили — общие `.kb-result-coach` / `.kb-bub` (`styles/kit`). Подложка лица белая (ТАБУ: шарф на синем).
 */
import { artUrl } from '../../art/assets';
import { useCoach } from '../../app/coach/who';

defineProps<{ text: string }>();
const who = useCoach();
</script>

<template>
  <div class="kb-result-coach">
    <img
      class="ava"
      :src="artUrl(who.face)"
      :alt="who.name"
    >
    <div class="kb-bub">
      <b class="nm">{{ who.name }}</b>
      <p>{{ text }}</p>
    </div>
  </div>
</template>
