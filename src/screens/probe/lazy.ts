/**
 * Блок «Проверка» страницы родителя подключается лениво и только под `__NEXT_TOOLS__` (069-Р2): в выпуске ветка мертва, `import()` выброшен
 * до разбиения на чанки, `ProbeBlock*` в сборке нет (ворота `tools/site-gate.mjs`). Условие — литерал здесь, а не константа из другого модуля.
 */
import { defineAsyncComponent } from 'vue';

export const ProbeBlock = __NEXT_TOOLS__ ? defineAsyncComponent(() => import('./ProbeBlock.vue')) : null;
