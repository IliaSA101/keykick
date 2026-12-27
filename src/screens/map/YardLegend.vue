<script setup lang="ts">
/**
 * Легенда точек-уроков под окном уроков двора (24.11 п. 7, вариант В): сыгран, сегодня, за звёздами (звезда вместо кольца).
 * Тип матча показывается в окне двора и карточке урока, не на точке. Стоит справа от портрета тренера.
 */
import StarIcon from '../../components/kit/StarIcon.vue';
import { ru } from '../../i18n/ru';

const t = { ...ru.map.legend, cur: ru.map.today };
</script>

<template>
  <div class="ylegend">
    <i class="pip done" />{{ t.done }} <i class="pip cur" />{{ t.cur }} <i
      class="pip ring"
      aria-hidden="true"
    ><StarIcon
      :size="11"
      :mark="false"
    /></i>{{ t.ring }}
  </div>
</template>

<style scoped>
.ylegend {
  position: absolute;
  left: 68px; /* справа от портрета тренера: белое кольцо портрета на легенду не заходит */
  bottom: 12px;
  z-index: 3;
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 5px 10px;
  border-radius: 10px;
  font-size: 12px;
  background: rgb(18 18 46 / 0.85);
}
.ylegend .pip {
  margin-left: 6px;
}
</style>
