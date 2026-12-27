/**
 * Состояние ручного открытия единого окна «Что нового» (072 Т36, Момент 17, Э9.03).
 * Открывается с титульной заставки `#/` и из меню игрока `PlayerMenu.vue` поверх любого экрана.
 */
import { readonly, ref } from 'vue';

const open = ref(false);

/** Открыто ли окно «Что нового» по ручному клику игрока. */
export const whatsNewOpen = readonly(open);

/** Открыть окно «Что нового» поверх текущего экрана. */
export function openWhatsNew(): void {
  open.value = true;
}

/** Закрыть окно «Что нового». */
export function closeWhatsNew(): void {
  open.value = false;
}
