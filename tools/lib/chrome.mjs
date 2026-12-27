// Общее для оснастки проверки: системный Chrome и порты стендов.
// Браузер не качаем: Playwright берёт установленный Chrome (channel: 'chrome').
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { chromium } from '@playwright/test'
import { spawnBin } from './exec.mjs'

/** Порты стендов оснастки (5174 — владельца, 5175+ — оркестратора). */
export const PORTS = { e2e: 5290, shots: 5291, smoke: 5292 }

/** Запускает системный Chrome. Нет Chrome — понятная ошибка, ничего не скачиваем. */
export async function launchChrome() {
  try {
    const hasRamTmp = process.platform === 'win32' && fs.existsSync('R:\\Temp')
    return await chromium.launch({
      channel: 'chrome',
      ...(hasRamTmp ? { args: ['--disk-cache-dir=R:\\Temp\\chrome-cache'] } : {}),
    })
  } catch (e) {
    throw new Error(`нет системного Chrome (${e instanceof Error ? e.message.split('\n')[0] : e})`)
  }
}

/** Поднимает свой vite на порту; ждёт ответа /keykick/; stop() гасит только свой процесс. */
export async function startVite(port) {
  const url = `http://localhost:${port}/keykick/`
  if (await answers(url)) throw new Error(`порт ${port} занят`)
  const hasRam = process.platform === 'win32' && fs.existsSync('R:\\')
  const env = hasRam
    ? { ...process.env, KK_CACHE_DIR: `R:\\kk-cache\\vite-${port}`, TEMP: 'R:\\Temp', TMP: 'R:\\Temp' }
    : process.env
  // Своя группа процессов: прямой запуск vite.js на Node без npx/cmd, stop() гасит дерево процессов на Linux и Windows.
  const child = spawnBin('vite', ['--port', String(port), '--strictPort', '--bypass-lock'], {
    stdio: 'ignore',
    detached: process.platform !== 'win32',
    env,
  })
  const stop = () => {
    if (child.exitCode !== null) return
    if (process.platform === 'win32') {
      spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
      return
    }
    try {
      process.kill(-child.pid, 'SIGTERM')
    } catch {
      child.kill('SIGTERM')
    }
  }
  for (let i = 0; i < 100; i++) {
    if (child.exitCode !== null) throw new Error(`vite не запустился на порту ${port}`)
    if (await answers(url)) return stop
    await new Promise((r) => setTimeout(r, 200))
  }
  stop()
  throw new Error(`vite не ответил на порту ${port}`)
}

async function answers(url) {
  try {
    return (await fetch(url)).ok
  } catch {
    return false
  }
}
