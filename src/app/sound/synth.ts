/**
 * Синтез звуков игры на Web Audio (ТЗ-11.22, 11.24; 0 кредитов): щелчок верной клавиши, «бум» ошибки, монета, звезда,
 * шаг по сетке, верно / неверно в «Школе», окно, фанфара, «открылось», «туман расходится», отклик декора.
 * Рецепты — данные (`RECIPES`), их проверяет тест; `render` ставит их на контекст. Без контекста — тишина.
 */

export type SynthName = 'key' | 'click' | 'boom' | 'coin' | 'star' | 'step' | 'right' | 'wrong' | 'window' | 'fanfare' | 'open' | 'fog' | 'decor';

/** Один тон: старт `at` и длина `len` в секундах, частота `from` → `to` (Гц), пик `gain` (0…1 до общей громкости). */
export interface Tone {
  at: number;
  len: number;
  type: 'sine' | 'triangle' | 'square';
  from: number;
  to?: number;
  gain: number;
}

const t = (at: number, len: number, type: Tone['type'], from: number, gain: number, to?: number): Tone =>
  to === undefined ? { at, len, type, from, gain } : { at, len, type, from, to, gain };

export const RECIPES: Readonly<Record<SynthName, readonly Tone[]>> = {
  key: [t(0, 0.024, 'sine', 165, 0.09, 72), t(0, 0.012, 'triangle', 240, 0.04, 120)],
  click: [t(0, 0.04, 'triangle', 1800, 0.12, 900)],
  boom: [t(0, 0.22, 'sine', 140, 0.5, 60), t(0, 0.1, 'triangle', 90, 0.3, 50)],
  coin: [t(0, 0.07, 'square', 988, 0.14), t(0.07, 0.22, 'square', 1319, 0.14)],
  star: [t(0, 0.12, 'sine', 784, 0.25), t(0.1, 0.12, 'sine', 988, 0.25), t(0.2, 0.3, 'sine', 1319, 0.28)],
  step: [t(0, 0.05, 'triangle', 440, 0.15, 330)],
  right: [t(0, 0.09, 'sine', 660, 0.22), t(0.09, 0.18, 'sine', 880, 0.22)],
  wrong: [t(0, 0.2, 'triangle', 220, 0.25, 150)],
  window: [t(0, 0.12, 'sine', 520, 0.18, 700)],
  fanfare: [t(0, 0.12, 'square', 523, 0.16), t(0.12, 0.12, 'square', 659, 0.16), t(0.24, 0.12, 'square', 784, 0.16), t(0.36, 0.4, 'square', 1047, 0.18)],
  open: [t(0, 0.1, 'sine', 600, 0.2, 900), t(0.1, 0.25, 'sine', 900, 0.22, 1200)],
  fog: [t(0, 0.6, 'sine', 300, 0.12, 700)],
  decor: [t(0, 0.08, 'triangle', 700, 0.18, 1000), t(0.08, 0.1, 'triangle', 1000, 0.15, 800)],
};

interface Param {
  setValueAtTime(v: number, t: number): unknown;
  linearRampToValueAtTime(v: number, t: number): unknown;
}

/** Часть Web Audio, которую берёт синтез; настоящий `AudioContext` подходит, тесту хватает записывающего двойника. */
export interface CtxLike {
  currentTime: number;
  destination: unknown;
  createOscillator(): { type: string; frequency: Param; connect(n: unknown): unknown; start(t: number): void; stop(t: number): void };
  createGain(): { gain: Param; connect(n: unknown): unknown };
}

/** Ставит рецепт на контекст с общей громкостью `vol` (0…1); громкость 0 — ничего не ставит. */
export function render(ctx: CtxLike, name: SynthName, vol: number): void {
  if (!(vol > 0)) return;
  const t0 = ctx.currentTime;
  for (const tone of RECIPES[name]) {
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = tone.type;
    osc.frequency.setValueAtTime(tone.from, t0 + tone.at);
    if (tone.to !== undefined) osc.frequency.linearRampToValueAtTime(tone.to, t0 + tone.at + tone.len);
    // Короткий подъём и спад — без щелчка на краях тона.
    amp.gain.setValueAtTime(0, t0 + tone.at);
    amp.gain.linearRampToValueAtTime(tone.gain * vol, t0 + tone.at + Math.min(0.01, tone.len / 4));
    amp.gain.linearRampToValueAtTime(0, t0 + tone.at + tone.len);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(t0 + tone.at);
    osc.stop(t0 + tone.at + tone.len + 0.02);
  }
}
