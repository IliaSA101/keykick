/**
 * Фон игры (071 Т13, ТЗ-11.11/11.12, Момент 14): музыка меню, перерыва и победы; во время печати — только петля трибун
 * на самостоятельном канале `stands` с умным auto-ducking (~22 % база, ~12 % при наборе, ~55 % волна на 1,5 с).
 * До первого жеста ничего не создаёт и не запускает. Настройки читаются при каждой сверке; сбой файла — тишина, игра идёт.
 */
import { duckBusy, initialDuck, onDuckSurge, onDuckTyping, standsVolume, stepDuck, type DuckState } from '../../engine/sound/ducking';
import { levelOf, type SoundSettings } from '../../engine/sound/settings';
import type { AudioLike } from './play';

export type BackgroundScene = 'menu' | 'break' | 'victory' | 'match' | 'off';

export const BACKGROUND_FILES = {
  menu: 'home-a.ogg',
  break: 'match-a.ogg',
  victory: 'title-a.ogg',
  stands: 'stands-loop.ogg',
} as const;

type MakeAudio = (file: string) => AudioLike | undefined;
export type DeferAudio = (run: () => void) => () => void;

const browserAudio: MakeAudio = (file) => {
  const audio = new globalThis.Audio();
  audio.preload = 'none';
  audio.src = `${import.meta.env.BASE_URL}art/music/${file}`;
  return audio;
};

interface Channel {
  file: string;
  audio: AudioLike;
  playing: boolean;
}

export interface StandsHooks {
  typing(): void;
  surge(): void;
}

let activeStands: StandsHooks | undefined;

/** Зарегистрировать активный фон для сигналов auto-ducking трибун из событий матча. */
export function setStandsHooks(hooks: StandsHooks | undefined): void {
  activeStands = hooks;
}

/** Сообщить фону трибун об активном наборе строки (плавное приглушение до ~12 %). */
export function notifyStandsTyping(): void {
  activeStands?.typing();
}

/** Сообщить фону трибун о голе / сейве / свистке (живая волна ~55 % на 1,5 с). */
export function notifyStandsSurge(): void {
  activeStands?.surge();
}

const TICK_MS = 60;

/** Фоновый проигрыватель на своих настройках, фабрике Audio, часах и опциональной отсрочке `.ogg` после старта экрана. */
export function createBackground(
  settings: () => SoundSettings,
  make: MakeAudio = browserAudio,
  now: () => number = () => Date.now(),
  defer?: DeferAudio,
) {
  let unlocked = false;
  let inUnlock = false;
  let scene: BackgroundScene = 'off';
  let music: Channel | undefined;
  let stands: Channel | undefined;
  let duck: DuckState = initialDuck();
  let timer: ReturnType<typeof globalThis.setInterval> | undefined;
  let cancelDefer: (() => void) | undefined;

  function clearDefer(): void {
    cancelDefer?.();
    cancelDefer = undefined;
  }

  function stopTimer(): void {
    if (timer === undefined) return;
    globalThis.clearInterval(timer);
    timer = undefined;
  }

  function applyChannel(
    current: Channel | undefined,
    file: string,
    vol: number,
    loop: boolean,
    allowDefer: boolean,
  ): { channel: Channel | undefined; needsDefer: boolean } {
    if (vol === 0 || !unlocked) {
      if (current?.playing) current.audio.pause();
      if (current) current.playing = false;
      return { channel: current, needsDefer: false };
    }
    if (current?.file !== file) {
      if (current?.playing) current.audio.pause();
      if (allowDefer) return { channel: undefined, needsDefer: true };
      try {
        const audio = make(file);
        current = audio === undefined ? undefined : { file, audio, playing: false };
      } catch {
        current = undefined;
      }
    }
    if (!current) return { channel: undefined, needsDefer: false };
    current.audio.volume = vol;
    current.audio.loop = loop;
    if (!current.playing) {
      current.playing = true;
      try {
        void current.audio.play().catch(() => {
          if (current) current.playing = false;
        });
      } catch {
        current.playing = false;
      }
    }
    return { channel: current, needsDefer: false };
  }

  function apply(allowDefer: boolean = defer !== undefined && !inUnlock): void {
    const s = settings();
    const track = scene === 'menu' || scene === 'break' || scene === 'victory' ? BACKGROUND_FILES[scene] : '';
    const mRes = applyChannel(music, track, track === '' ? 0 : levelOf(s, 'music'), scene !== 'victory', allowDefer);
    music = mRes.channel;
    const standsVol = scene === 'match' ? standsVolume(s, duck.gain) : 0;
    const sRes = applyChannel(stands, BACKGROUND_FILES.stands, standsVol, true, allowDefer);
    stands = sRes.channel;
    if (scene !== 'match' || standsVol === 0 || !unlocked) stopTimer();
    if (mRes.needsDefer || sRes.needsDefer) {
      cancelDefer ??= defer?.(() => {
        cancelDefer = undefined;
        apply(false);
      });
    } else {
      clearDefer();
    }
  }

  function tick(): void {
    const t = now();
    duck = stepDuck(duck, t);
    apply(cancelDefer !== undefined);
    if (scene !== 'match' || !duckBusy(duck, t)) stopTimer();
  }

  function ensureTimer(): void {
    if (timer !== undefined || scene !== 'match' || !unlocked || standsVolume(settings(), 1) === 0) return;
    timer = globalThis.setInterval(tick, TICK_MS);
  }

  return {
    /** Выбрать сцену; повтор той же сцены не создаёт второй Audio и не начинает трек заново. */
    sync(next: BackgroundScene): void {
      if (next !== 'match' && scene === 'match') {
        duck = initialDuck();
        stopTimer();
      }
      scene = next;
      apply();
    },
    /** Уже получен первый жест ребёнка (разрешение браузера на звук). */
    get unlocked(): boolean {
      return unlocked;
    },
    /** Первый жест ребёнка: браузер разрешает запуск; вызывать прямо из обработчика pointerdown/keydown. */
    unlock(): void {
      if (unlocked) return;
      unlocked = true;
      clearDefer();
      inUnlock = true;
      try {
        apply(false);
      } finally {
        inUnlock = false;
      }
    },
    /** Перечитать настройки после действия меню или изменения другой вкладки. */
    refresh: () => apply(),
    /** Сигнал активного набора строки: плавно уводит трибуны к ~12 %. */
    duckTyping(): void {
      if (scene !== 'match') return;
      duck = onDuckTyping(duck, now());
      ensureTimer();
    },
    /** Сигнал гола / сейва / свистка: волна трибун ~55 % на 1,5 с. */
    duckSurge(): void {
      if (scene !== 'match') return;
      duck = onDuckSurge(duck, now());
      tick();
      ensureTimer();
    },
    /** Продвинуть шаг плавного auto-ducking вручную (для тестов и таймера). */
    tick,
    /** Остановить оба канала при уходе последней шапки; факт первого жеста сохраняется для следующего экрана. */
    stop(): void {
      scene = 'off';
      duck = initialDuck();
      stopTimer();
      clearDefer();
      apply(false);
    },
  };
}
