/**
 * Двухрежимное меню звука (073 Т6, Момент 9): бегунки режима «Уровни» (`SoundLevels.vue`) и их шаг 5 %
 * для всех 6 каналов в связке с `setChannelLevel` / `toggleChannel` / `shownLevel`.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { createBackground } from '../../src/app/sound/music';
import type { AudioLike } from '../../src/app/sound/play';
import { STANDS_DUCK } from '../../src/engine/sound/ducking';
import { DEFAULT_SOUND, setChannelLevel, shownLevel, soundFrom, toggleChannel } from '../../src/engine/sound/settings';

describe('sound: двухрежимное меню и бегунки «Уровни» (073 Т6, Момент 9)', () => {
  it('К13 073 Т6 (Момент 9): бегунок 0–100 % с шагом 5 % меняет громкость каждого из 6 каналов, 0 % выключает с памятью уровня', () => {
    // Ловит: расхождение шага бегунков в SoundLevels.vue с setChannelLevel/shownLevel для любого из 6 каналов.
    const levelsCode = readFileSync(new URL('../../src/components/sound/SoundLevels.vue', import.meta.url), 'utf8');
    expect(levelsCode).toContain('min="0"');
    expect(levelsCode).toContain('max="100"');
    expect(levelsCode).toContain('step="5"');

    const controls = ['on', 'sfx', 'stands', 'music', 'keyClick', 'voice'] as const;
    let s = soundFrom({ on: true, keyClick: true, vol: 0.8, levels: { sfx: 0.7, stands: 0.6, music: 0.5, keyClick: 0.4, voice: 0.9 } });
    for (const key of controls) {
      const patch = setChannelLevel(s, key, 0.35);
      s = soundFrom({ ...s, ...patch, levels: { ...s.levels, ...patch.levels } });
      expect(Math.round(shownLevel(s, key) * 100), `${key} = 35%`).toBe(35);

      const zeroPatch = setChannelLevel(s, key, 0);
      s = soundFrom({ ...s, ...zeroPatch, levels: { ...s.levels, ...zeroPatch.levels } });
      expect(Math.round(shownLevel(s, key) * 100), `${key} = 0%`).toBe(0);

      const backPatch = toggleChannel(s, key);
      s = soundFrom({ ...s, ...backPatch, levels: { ...s.levels, ...backPatch.levels } });
      expect(Math.round(shownLevel(s, key) * 100), `${key} restored 35%`).toBe(35);
    }
  });

  it('К4 (075 Т4): createBackground с defer откладывает подгрузку нового .ogg после старта экрана, сразу гасит старый трек и отменяет при stop()', () => {
    // Ловит: синхронное скачивание .ogg во время старта/перехода экрана или неотменённая загрузка музыки ушедшего экрана.
    const made: { file: string; pauses: number; plays: number }[] = [];
    let pendingRun: (() => void) | null = null;
    let cancelled = 0;
    const bg = createBackground(
      () => DEFAULT_SOUND,
      (file): AudioLike => {
        const row = { file, pauses: 0, plays: 0 };
        made.push(row);
        return { volume: 1, loop: false, pause: () => void row.pauses++, play: () => (row.plays++, Promise.resolve()) };
      },
      () => 0,
      (run) => {
        pendingRun = run;
        return () => {
          pendingRun = null;
          cancelled++;
        };
      },
    );

    // Первый жест пользователя запускает звук синхронно (для политики Autoplay браузера).
    bg.sync('menu');
    expect(made).toHaveLength(0);
    bg.unlock();
    expect(made.map((x) => x.file)).toEqual(['home-a.ogg']);

    // Переход на новый экран (сцена break): старый трек гасится сразу, а новый .ogg ждёт окончания старта экрана (defer).
    bg.sync('break');
    expect(made[0]?.pauses).toBe(1);
    expect(made.map((x) => x.file)).toEqual(['home-a.ogg']);
    expect(pendingRun).not.toBeNull();
    pendingRun!();
    expect(made.map((x) => x.file)).toEqual(['home-a.ogg', 'match-a.ogg']);
    expect(made[1]?.plays).toBe(1);

    // Уход с экрана до срабатывания defer отменяет подгрузку .ogg.
    bg.sync('victory');
    expect(made[1]?.pauses).toBe(1);
    expect(made).toHaveLength(2);
    bg.stop();
    expect(cancelled).toBeGreaterThanOrEqual(1);
    expect(pendingRun).toBeNull();
    expect(made).toHaveLength(2);
  });

  it('К4 (075 Т4): вход в сцену match с defer и серия duckTyping() каждые 60 мс не срывают и не откладывают запуск stands-loop.ogg', () => {
    // Ловит: голодание stands-loop.ogg во время печати, когда тики auto-ducking каждые 60 мс сбрасывают таймер defer (250/1200 мс), или срыв defer повторным unlock().
    vi.useFakeTimers();
    let clock = 1000;
    const made: { file: string; audio: AudioLike; plays: number; pauses: number }[] = [];
    let deferScheduled = 0;
    const bg = createBackground(
      () => DEFAULT_SOUND,
      (file): AudioLike => {
        const row = {
          file,
          plays: 0,
          pauses: 0,
          audio: { volume: 1, loop: false, pause: () => void row.pauses++, play: () => (row.plays++, Promise.resolve()) },
        };
        made.push(row);
        return row.audio;
      },
      () => clock,
      (run) => {
        deferScheduled++;
        const id = globalThis.setTimeout(run, 250);
        return () => globalThis.clearTimeout(id);
      },
    );
    try {
      bg.sync('menu');
      bg.unlock();
      expect(made.map((x) => x.file)).toEqual(['home-a.ogg']);

      bg.sync('match');
      expect(made[0]?.pauses).toBe(1);
      expect(made).toHaveLength(1);
      expect(deferScheduled).toBe(1);

      // Непрерывная печать каждые 60 мс (5 × 60 = 300 мс > 250 мс) не перепланирует defer и даёт stands-loop.ogg стартовать вовремя.
      for (let i = 0; i < 5; i++) {
        clock += 60;
        bg.duckTyping();
        vi.advanceTimersByTime(60);
      }
      expect(deferScheduled).toBe(1);
      expect(made.map((x) => x.file)).toEqual(['home-a.ogg', 'stands-loop.ogg']);
      expect(made[1]?.plays).toBe(1);
      expect(made[1]?.audio.volume).toBeLessThan(STANDS_DUCK.base * DEFAULT_SOUND.vol);

      // Повторный unlock() после первого жеста (например, Enter при смене шапки) не срывает отложенную загрузку синхронно.
      bg.sync('victory');
      expect(made).toHaveLength(2);
      bg.unlock();
      expect(made).toHaveLength(2);
      vi.advanceTimersByTime(250);
      expect(made.map((x) => x.file)).toEqual(['home-a.ogg', 'stands-loop.ogg', 'title-a.ogg']);
    } finally {
      bg.stop();
      vi.useRealTimers();
    }
  });
});
