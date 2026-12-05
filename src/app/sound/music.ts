/**
 * Фон игры (071 Т13, ТЗ-11.11/11.12): музыка меню, перерыва и победы; во время печати — только петля трибун.
 * До первого жеста ничего не создаёт и не запускает. Настройки читаются при каждой сверке; сбой файла — тишина, игра идёт.
 */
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
const browserAudio: MakeAudio = (file) => new globalThis.Audio(`${import.meta.env.BASE_URL}art/music/${file}`);

interface Channel {
  file: string;
  audio: AudioLike;
  playing: boolean;
}

/** Фоновый проигрыватель на своих настройках и фабрике Audio (тест подставляет обе). */
export function createBackground(settings: () => SoundSettings, make: MakeAudio = browserAudio) {
  let unlocked = false;
  let scene: BackgroundScene = 'off';
  let music: Channel | undefined;
  let stands: Channel | undefined;

  function applyChannel(current: Channel | undefined, file: string, vol: number, loop: boolean): Channel | undefined {
    if (vol === 0 || !unlocked) {
      if (current?.playing) current.audio.pause();
      if (current) current.playing = false;
      return current;
    }
    if (current?.file !== file) {
      if (current?.playing) current.audio.pause();
      try {
        const audio = make(file);
        current = audio === undefined ? undefined : { file, audio, playing: false };
      } catch {
        current = undefined;
      }
    }
    if (!current) return undefined;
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
    return current;
  }

  function apply(): void {
    const s = settings();
    const track = scene === 'menu' || scene === 'break' || scene === 'victory' ? BACKGROUND_FILES[scene] : '';
    music = applyChannel(music, track, track === '' ? 0 : levelOf(s, 'music'), scene !== 'victory');
    stands = applyChannel(stands, BACKGROUND_FILES.stands, scene === 'match' ? levelOf(s, 'sfx') : 0, true);
  }

  return {
    /** Выбрать сцену; повтор той же сцены не создаёт второй Audio и не начинает трек заново. */
    sync(next: BackgroundScene): void {
      scene = next;
      apply();
    },
    /** Первый жест ребёнка: браузер разрешает запуск; вызывать прямо из обработчика pointerdown/keydown. */
    unlock(): void {
      unlocked = true;
      apply();
    },
    /** Перечитать настройки после действия меню или изменения другой вкладки. */
    refresh: apply,
    /** Остановить оба канала при уходе последней шапки; факт первого жеста сохраняется для следующего экрана. */
    stop(): void {
      scene = 'off';
      apply();
    },
  };
}
