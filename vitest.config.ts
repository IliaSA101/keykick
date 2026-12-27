/**
 * Тесты — на чистой логике (src/engine, контент, сохранение) и стражи по исходникам.
 * Окружение — обычный node: проверяемые модули не тянут Vue и DOM.
 * Экраны проверяются глазами в браузере, DOM-тесты виджетов появятся с Фазы 2.
 */
import fs from 'node:fs';
import os from 'node:os';
import { defineConfig } from 'vitest/config';

// На Windows с RAM-диском R:\Temp направляем временные каталоги тестов в ОЗУ, минуя диск C:.
if (process.platform === 'win32' && fs.existsSync('R:\\Temp')) {
  process.env.TEMP = 'R:\\Temp';
  process.env.TMP = 'R:\\Temp';
}

// Число воркеров считаем по ядрам CPU (без привязки к сжатому баллону Hyper-V Dynamic Memory).
const cpus = os.cpus().length;
const maxWorkers = Number(process.env.KK_VITEST_WORKERS) || Math.max(2, cpus > 4 ? cpus - 1 : cpus);

// Файлы, использующие process.chdir, vi.mock/stubGlobal/resetModules, vite.createServer или vi.spyOn —
// всегда гоняются в строгой изоляции (pool: 'forks', isolate: true). В CI изолированы все файлы.
const ISOLATED_FILES = [
  'tests/cup/teams.test.ts',
  'tests/home/rules.test.ts',
  'tests/break/input.test.ts',
  'tests/crash/crash.test.ts',
  'tests/cup/finish.test.ts',
  'tests/match/result.test.ts',
  'tests/preload/browser.test.ts',
  'tests/save/session.test.ts',
  'tests/save/storage.test.ts',
  'tests/base/open.test.ts',
  'tests/match/frame.test.ts',
  'tests/**/entry.test.ts',
  'tests/**/shell.test.ts',
];

const shared = {
  environment: 'node' as const,
  pool: 'forks' as const,
  maxWorkers,
  testTimeout: 30_000,
  hookTimeout: 30_000,
};

export default defineConfig({
  // оснастка /next/ (069-Р2): в тестах — как в dev, маршруты стенда кадра подключены (литерал задаёт и vite.config.ts)
  define: { __NEXT_TOOLS__: true },
  test: {
    ...shared,
    reporters: 'dot',
    ...(process.env.CI
      ? { include: ['tests/**/*.test.ts'], isolate: true }
      : {
          projects: [
            {
              extends: true,
              test: { name: 'isolated', include: ISOLATED_FILES, isolate: true },
            },
            {
              extends: true,
              test: { name: 'fast', include: ['tests/**/*.test.ts'], exclude: ISOLATED_FILES, isolate: false },
            },
          ],
        }),
  },
});
