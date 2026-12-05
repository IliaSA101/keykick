<script setup lang="ts">
/**
 * Единая монета игры (`art/icons/coin.webp`, ключ `iconCoin`, решение владельца 24.11 п. 5).
 * Компактная одиночная иконка без подписи — рядом всегда стоит число или слово; размеры плашек и тексты не меняет.
 */
import { artUrl } from '../../art/assets';

withDefaults(defineProps<{ size?: number }>(), { size: 22 });
</script>

<template>
  <img
    class="coin-ic"
    :src="artUrl('iconCoin')"
    :width="size"
    :height="size"
    alt=""
    aria-hidden="true"
  >
</template>

<style scoped>
.coin-ic {
  display: inline-block;
  flex: none;
  vertical-align: -0.18em;
  object-fit: contain;
}
</style>
