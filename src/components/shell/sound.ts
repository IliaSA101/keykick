/**
 * Звук: переключатель шапки и общие настройки. Живёт в записи устройства (`device.sound`, 071-Р8), переживает F5;
 * сама запись и чтение — `app/sound/prefs.ts`. Звуки игры читают `soundOn`.
 */
import { computed, onMounted, onUnmounted, watch, type Ref } from 'vue';
import { createBackground, setStandsHooks, type BackgroundScene } from '../../app/sound/music';
import { refreshFileSounds } from '../../app/sound/play';
import { useSoundPrefs } from '../../app/sound/prefs';
import type { SoundPatch } from '../../engine/sound/settings';

export const soundOn = computed(() => useSoundPrefs().settings.value.on);
export const soundSettings = computed(() => useSoundPrefs().settings.value);

export function toggleSound(): void {
  useSoundPrefs().set({ on: !soundOn.value });
}

export function setSound(patch: SoundPatch): void {
  useSoundPrefs().set(patch);
}

let background: ReturnType<typeof createBackground> | undefined;
let backgroundOwner: object | undefined;

/** Отложить подгрузку `.ogg` фоновой музыки до отрисовки и простоя нового экрана (075 Т4, Орг п. 4). */
function deferAfterScreenStart(run: () => void): () => void {
  let cancelled = false;
  let rafId: number | undefined;
  let idleId: number | undefined;
  let timerId: ReturnType<typeof globalThis.setTimeout> | undefined;
  const scheduleIdle = (): void => {
    if (cancelled) return;
    if (typeof globalThis.requestIdleCallback === 'function') {
      idleId = globalThis.requestIdleCallback(() => {
        if (!cancelled) run();
      }, { timeout: 1200 });
    } else {
      timerId = globalThis.setTimeout(() => {
        if (!cancelled) run();
      }, 250);
    }
  };
  if (typeof globalThis.requestAnimationFrame === 'function') {
    rafId = globalThis.requestAnimationFrame(scheduleIdle);
  } else {
    scheduleIdle();
  }
  return () => {
    cancelled = true;
    if (rafId !== undefined && typeof globalThis.cancelAnimationFrame === 'function') globalThis.cancelAnimationFrame(rafId);
    if (idleId !== undefined && typeof globalThis.cancelIdleCallback === 'function') globalThis.cancelIdleCallback(idleId);
    if (timerId !== undefined) globalThis.clearTimeout(timerId);
  };
}

/** Фон текущей шапки. Владелец не даёт старой шапке остановить звук новой при смене экрана. */
export function useBackgroundSound(scene: Ref<BackgroundScene>): void {
  const self = {};
  background ??= createBackground(() => useSoundPrefs().settings.value, undefined, undefined, deferAfterScreenStart);
  const player = background;
  let mounted = false;
  const sync = (): void => {
    backgroundOwner = self;
    setStandsHooks({ typing: () => player.duckTyping(), surge: () => player.duckSurge() });
    player.sync(scene.value);
  };
  watch(scene, () => {
    if (mounted) sync();
  });
  watch(soundSettings, () => {
    refreshFileSounds();
    if (backgroundOwner === self) player.refresh();
  }, { deep: true });

  let bound = false;
  function bind(on: boolean): void {
    if (bound === on) return;
    bound = on;
    const f = on ? globalThis.addEventListener : globalThis.removeEventListener;
    f('pointerdown', unlock, true);
    f('keydown', unlock, true);
  }
  function unlock(): void {
    bind(false);
    if (player.unlocked) return;
    backgroundOwner = self;
    setStandsHooks({ typing: () => player.duckTyping(), surge: () => player.duckSurge() });
    player.unlock();
  }
  onMounted(() => {
    mounted = true;
    if (!player.unlocked) bind(true);
    sync();
  });
  onUnmounted(() => {
    mounted = false;
    bind(false);
    if (backgroundOwner === self) {
      player.stop();
      setStandsHooks(undefined);
      backgroundOwner = undefined;
    }
  });
}
