/**
 * Звук: переключатель шапки и общие настройки. Живёт в записи устройства (`device.sound`, 071-Р8), переживает F5;
 * сама запись и чтение — `app/sound/prefs.ts`. Звуки игры читают `soundOn`.
 */
import { computed, onMounted, onUnmounted, watch, type Ref } from 'vue';
import { createBackground, type BackgroundScene } from '../../app/sound/music';
import { refreshFileSounds } from '../../app/sound/play';
import { useSoundPrefs } from '../../app/sound/prefs';
import type { SoundSettings } from '../../engine/sound/settings';

export const soundOn = computed(() => useSoundPrefs().settings.value.on);
export const soundSettings = computed(() => useSoundPrefs().settings.value);

export function toggleSound(): void {
  useSoundPrefs().set({ on: !soundOn.value });
}

export function setSound(patch: Partial<SoundSettings>): void {
  useSoundPrefs().set(patch);
}

let background: ReturnType<typeof createBackground> | undefined;
let backgroundOwner: object | undefined;

/** Фон текущей шапки. Владелец не даёт старой шапке остановить звук новой при смене экрана. */
export function useBackgroundSound(scene: Ref<BackgroundScene>): void {
  const self = {};
  background ??= createBackground(() => useSoundPrefs().settings.value);
  const player = background;
  const sync = (): void => {
    backgroundOwner = self;
    player.sync(scene.value);
  };
  watch(scene, sync, { immediate: true });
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
    player.unlock();
    sync();
  }
  onMounted(() => bind(true));
  onUnmounted(() => {
    bind(false);
    if (backgroundOwner === self) {
      player.stop();
      backgroundOwner = undefined;
    }
  });
}
