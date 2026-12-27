/**
 * Звуки событий матча (071 Т13, ТЗ-11.24): клавиша и ошибка — синтезом, остальное — локальными файлами.
 * У каждого файла есть запасной синтез на случай сбоя загрузки. Проигрывание идёт через общие настройки `app/sound/play`.
 */
import type { Effect, SoundName } from '../../engine/match';
import { levelOf } from '../../engine/sound/settings';
import { notifyStandsSurge, notifyStandsTyping } from './music';
import { playFile, playSynth } from './play';
import { useSoundPrefs } from './prefs';
import type { SynthName } from './synth';

export const MATCH_SFX: Readonly<Partial<Record<SoundName, string>>> = {
  goal: 'goal.mp3',
  concede: 'groan.mp3',
  save: 'kick.mp3',
  whistle: 'whistle-end.mp3',
};

const FALLBACK: Readonly<Record<SoundName, SynthName>> = {
  key: 'key',
  miss: 'boom',
  goal: 'fanfare',
  concede: 'boom',
  save: 'click',
  whistle: 'fanfare',
};

export type MatchCue = { synth: SynthName } | { file: string; fallback: SynthName };

/** Эффекты движка → команды проигрывателю; не-звуковые эффекты пропускаются. */
export function matchCues(effects: readonly Effect[]): MatchCue[] {
  const out: MatchCue[] = [];
  for (const e of effects) {
    if (e.kind !== 'sound') continue;
    const file = MATCH_SFX[e.sound];
    out.push(file === undefined ? { synth: FALLBACK[e.sound] } : { file, fallback: FALLBACK[e.sound] });
  }
  return out;
}

const SURGE_SOUNDS = new Set<SoundName>(['goal', 'save', 'whistle']);
const TYPING_SOUNDS = new Set<SoundName>(['key', 'miss']);
const SURGE_FILES = new Set<string>(['goal.mp3', 'kick.mp3', 'keeper-save.mp3', 'whistle-start.mp3', 'whistle-end.mp3']);

/** Сыграть все звуки шага движка в их порядке и передать сигналы auto-ducking фону трибун. */
export function playMatchEffects(effects: readonly Effect[]): void {
  for (const e of effects) {
    if (e.kind !== 'sound') continue;
    if (SURGE_SOUNDS.has(e.sound)) notifyStandsSurge();
    else if (TYPING_SOUNDS.has(e.sound)) notifyStandsTyping();
  }
  for (const cue of matchCues(effects)) {
    if ('synth' in cue) playSynth(cue.synth);
    else playFile(cue.file, cue.fallback);
  }
}

const FILE_FALLBACK = new Map<string, SynthName>();
for (const name of Object.keys(MATCH_SFX) as SoundName[]) {
  const file = MATCH_SFX[name];
  if (file !== undefined) FILE_FALLBACK.set(file, FALLBACK[name]);
}

/** Звуки серии пенальти приходят списком файлов из `seriesPress`; запасной синтез тот же, что у событий матча. */
export function playMatchFiles(files: readonly string[]): void {
  for (const file of files) {
    if (SURGE_FILES.has(file)) notifyStandsSurge();
    playFile(file, FILE_FALLBACK.get(file) ?? 'boom');
  }
}

/** Тихий треск пиро-фонтанов М12 (074 Т2, Момент 7 ч. 2): возвращает `fadeOut(ms)` для затухания за 150 мс и остановки. */
export function startSparksSound(muted = false): (fadeMs?: number) => void {
  if (muted) return () => {};
  const vol = levelOf(useSoundPrefs().settings.value, 'sfx') * 0.45;
  if (vol <= 0 || typeof globalThis.Audio !== 'function') return () => {};
  let audio: HTMLAudioElement | null = null;
  let fadeTimer: ReturnType<typeof globalThis.setInterval> | undefined;
  try {
    audio = new globalThis.Audio(`${import.meta.env.BASE_URL}art/sfx/sparks.mp3`);
    audio.volume = vol;
    audio.loop = false;
    void audio.play().catch(() => {});
  } catch {
    return () => {};
  }
  return (fadeMs = 150) => {
    if (!audio) return;
    const el = audio;
    audio = null;
    if (fadeMs <= 0) {
      el.pause();
      return;
    }
    const startVol = el.volume;
    const steps = 6;
    const dt = Math.max(16, Math.round(fadeMs / steps));
    let n = 0;
    fadeTimer = globalThis.setInterval(() => {
      n += 1;
      if (n >= steps) {
        globalThis.clearInterval(fadeTimer);
        el.volume = 0;
        el.pause();
      } else {
        el.volume = Math.max(0, startVol * (1 - n / steps));
      }
    }, dt);
  };
}
