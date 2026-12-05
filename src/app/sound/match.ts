/**
 * Звуки событий матча (071 Т13, ТЗ-11.24): клавиша и ошибка — синтезом, остальное — локальными файлами.
 * У каждого файла есть запасной синтез на случай сбоя загрузки. Проигрывание идёт через общие настройки `app/sound/play`.
 */
import type { Effect, SoundName } from '../../engine/match';
import { playFile, playSynth } from './play';
import type { SynthName } from './synth';

export const MATCH_SFX: Readonly<Partial<Record<SoundName, string>>> = {
  goal: 'goal.mp3',
  concede: 'groan.mp3',
  save: 'kick.mp3',
  whistle: 'whistle-end.mp3',
};

const FALLBACK: Readonly<Record<SoundName, SynthName>> = {
  key: 'click',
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

/** Сыграть все звуки шага движка в их порядке. */
export function playMatchEffects(effects: readonly Effect[]): void {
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
  for (const file of files) playFile(file, FILE_FALLBACK.get(file) ?? 'boom');
}
