import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import packs from './tools/packs.mjs';

// Игра публикуется подразделом GitHub Pages, поэтому все пути идут с префиксом.
// Оснастка проверки (069-Р2): `__NEXT_TOOLS__` — литерал, который Vite подставляет в каждый модуль до сборки; только так мёртвая ветка
// с `import()` пропадает вместе с чанком (через константу из другого модуля Rolldown чанк всё равно выпускает — ворота `tools/site-gate.mjs`).
// Включена в разработке (serve, vitest) и в сборке канала /next/; в выпуске и сборках без канала — нет.
const nextTools = (command: string): string => JSON.stringify(command === 'serve' || process.env.VITE_KK_CHANNEL === 'next');

export default defineConfig(({ command }) => ({
  base: '/keykick/',
  define: { __NEXT_TOOLS__: nextTools(command) },
  // Пакеты лиг (060 §5): закрытые едут только при KK_EDITION=closed.
  plugins: [vue(), packs({ edition: process.env.KK_EDITION })],
  // Ограничиваем сканирование зависимостей точкой входа, чтобы не обходить сотни .html макетов на диске.
  optimizeDeps: { entries: ['index.html'] },
  ...(process.env.KK_CACHE_DIR ? { cacheDir: `${process.env.KK_CACHE_DIR}/vite` } : {}),
  // Служебные папки с точкой (там и копии агентов) — не наш код: без этого их правки перезагружали страницу.
  server: { host: true, watch: { ignored: ['**/.*/**'] } },
  build: { target: 'es2022', reportCompressedSize: false },
}));
