/**
 * Один вход «сыграть звук» (071 Т12): учитывает настройки (общий «без звука», раздельные звуки, громкость). Контекст Web Audio
 * создаётся при первом звуке (после жеста ребёнка — автоплей запрещён) и «будится»; нет контекста или он бросил — тихо.
 * `new AudioContext` — только здесь (страж Т13).
 */
import { levelOf, type SoundSettings } from '../../engine/sound/settings';
import { useSoundPrefs } from './prefs';
import { render, type CtxLike, type SynthName } from './synth';

type MakeCtx = () => (CtxLike & { state?: string; resume?: () => unknown }) | undefined;

/** Часть HTMLAudioElement, нужная проигрывателю; тест подставляет записывающий двойник. */
export interface AudioLike {
  volume: number;
  loop: boolean;
  pause(): void;
  play(): Promise<unknown>;
  addEventListener?(type: 'ended', listener: () => void): void;
  removeEventListener?(type: 'ended', listener: () => void): void;
}

type MakeAudio = (file: string) => AudioLike | undefined;
const browserAudio: MakeAudio = (file) => new globalThis.Audio(`${import.meta.env.BASE_URL}art/sfx/${file}`);

const browserCtx: MakeCtx = () => {
  const C = (globalThis as { AudioContext?: new () => CtxLike }).AudioContext;
  return C === undefined ? undefined : new C();
};

/** Игрок звука на своих настройках и своём контексте (тест подставляет оба). */
export function createPlayer(settings: () => SoundSettings, make: MakeCtx = browserCtx): (name: SynthName) => void {
  let ctx: ReturnType<MakeCtx>;
  let failed = false;
  return (name) => {
    const current = settings();
    if (name === 'key' && (!current.keyClick || !current.sfx)) return;
    const vol = name === 'key' ? levelOf(current, 'keyClick') : levelOf(current, 'sfx');
    if (vol === 0 || failed) return;
    try {
      ctx ??= make();
      if (ctx === undefined) {
        failed = true;
        return;
      }
      if (ctx.state === 'suspended') void ctx.resume?.();
      render(ctx, name, vol);
    } catch {
      failed = true;
    }
  };
}

export interface FilePlayer {
  (file: string, onFail: SynthName): void;
  /** Применить новые настройки к уже играющим файлам; нулевая громкость останавливает их. */
  refresh(): void;
  /** Остановить и забыть все активные файлы. */
  stop(): void;
}

/** Проигрыватель локальных файлов с общей громкостью и запасным синтезом на сбое файла. */
export function createFilePlayer(settings: () => SoundSettings, make: MakeAudio = browserAudio, fallback: (name: SynthName) => void = playSynth): FilePlayer {
  const active = new Map<AudioLike, () => void>();

  function forget(audio: AudioLike): void {
    const ended = active.get(audio);
    if (ended !== undefined) audio.removeEventListener?.('ended', ended);
    active.delete(audio);
  }
  function stop(): void {
    for (const audio of [...active.keys()]) {
      try {
        audio.pause();
      } catch {
        // Сломанный Audio всё равно забываем, остальные останавливаем.
      }
      forget(audio);
    }
  }
  function refresh(): void {
    const vol = levelOf(settings(), 'sfx');
    if (vol === 0) {
      stop();
      return;
    }
    for (const audio of active.keys()) audio.volume = vol;
  }
  function play(file: string, onFail: SynthName): void {
    const vol = levelOf(settings(), 'sfx');
    if (vol === 0) {
      stop();
      return;
    }
    let audio: AudioLike | undefined;
    try {
      audio = make(file);
      if (audio === undefined) {
        fallback(onFail);
        return;
      }
      audio.volume = vol;
      audio.loop = false;
      const current = audio;
      const ended = (): void => forget(current);
      active.set(current, ended);
      current.addEventListener?.('ended', ended);
      void current.play().catch(() => {
        forget(current);
        fallback(onFail);
      });
    } catch {
      if (audio !== undefined) forget(audio);
      fallback(onFail);
    }
  }
  play.refresh = refresh;
  play.stop = stop;
  return play;
}

/** Студийные SFX из `public/art/sfx/` (072 Т54 Ц4.3) с мягким откатом на процедурный синтез `synth.ts`. */
export const STUDIO_SFX = {
  coin: { file: 'coin-a.mp3', fallback: 'coin' },
  star: { file: 'star-chime.mp3', fallback: 'star' },
  packOpen: { file: 'pack-open.mp3', fallback: 'open' },
  fogReveal: { file: 'fog-reveal.mp3', fallback: 'fog' },
  keeperSave: { file: 'keeper-save.mp3', fallback: 'click' },
  recordBest: { file: 'record-best.mp3', fallback: 'fanfare' },
  paper: { file: 'sfx-paper.mp3', fallback: 'window' },
  flip: { file: 'sfx-flip.mp3', fallback: 'step' },
} as const satisfies Record<string, { file: string; fallback: SynthName }>;

export type StudioSfxName = keyof typeof STUDIO_SFX;

/** Проигрыватель студийных SFX поверх `FilePlayer` (тест подставляет свой `playFile`). */
export function createSfxPlayer(play: (file: string, onFail: SynthName) => void): (name: StudioSfxName) => void {
  return (name) => {
    const entry = STUDIO_SFX[name];
    play(entry.file, entry.fallback);
  };
}

let shared: ((name: SynthName) => void) | undefined;
let sharedFiles: ReturnType<typeof createFilePlayer> | undefined;

/** Немедленно применить изменение устройства к уже играющим файловым эффектам. */
export function refreshFileSounds(): void {
  sharedFiles?.refresh();
}

/** Сыграть локальный файл звука с общими настройками устройства. */
export function playFile(file: string, onFail: SynthName): void {
  sharedFiles ??= createFilePlayer(() => useSoundPrefs().settings.value);
  sharedFiles(file, onFail);
}

const SYNTH_TO_STUDIO: Partial<Record<SynthName, StudioSfxName>> = {
  coin: 'coin',
  star: 'star',
  open: 'packOpen',
  fog: 'fogReveal',
  fanfare: 'recordBest',
  window: 'paper',
  step: 'flip',
};

/** Сыграть звук эффекта: студийный .mp3 из `STUDIO_SFX` с откатом на синтез, иначе `synth.ts`. Не бросает. */
export function playSynth(name: SynthName): void {
  const sfx = SYNTH_TO_STUDIO[name];
  if (sfx !== undefined) {
    playFile(STUDIO_SFX[sfx].file, name);
    return;
  }
  shared ??= createPlayer(() => useSoundPrefs().settings.value);
  shared(name);
}
