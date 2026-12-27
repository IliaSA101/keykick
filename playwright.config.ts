import fs from 'node:fs'
import { defineConfig } from '@playwright/test'

// Сквозные проверки в настоящем Chrome (спека 015). Не входят в `npm run check`: запуск — `npm run e2e`.
// Свой dev-сервер на порту оснастки поднимает и гасит сам раннер; порт владельца (5174) не трогаем.
const PORT = 5290 // то же значение — PORTS.e2e в tools/lib/chrome.mjs
const hasRam = process.platform === 'win32' && fs.existsSync('R:\\Temp')
const pwDist = process.env.KK_E2E_DIST

export default defineConfig({
  testDir: 'tests/e2e',
  // Только от зависания: бюджет сценария (30 с) смотрим по напечатанному времени, не порогом.
  timeout: 60_000,
  fullyParallel: true,
  workers: 2,
  retries: 0,
  outputDir: hasRam ? 'R:\\Temp\\pw-out' : 'test-results',
  // забытый test.only молча выключил бы остальные сценарии — падаем всегда, не только в CI (web-frontend, 14.11)
  forbidOnly: true,
  reporter: 'list',
  use: {
    channel: 'chrome',
    baseURL: `http://localhost:${PORT}/keykick/`,
    reducedMotion: 'no-preference',
  },
  webServer: {
    command: pwDist
      ? `npx vite preview --port ${PORT} --strictPort --outDir "${pwDist}"`
      : `npx vite --port ${PORT} --strictPort --bypass-lock`,
    url: `http://localhost:${PORT}/keykick/`,
    reuseExistingServer: false,
    timeout: 30_000,
  },
})
