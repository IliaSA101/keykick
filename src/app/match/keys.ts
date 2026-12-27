/**
 * Клавиатурная маршрутизация экрана матча (вынесено из MatchScreen.vue без изменения поведения, Ц4.0c):
 * пенальти, серия ударов Кубка, перерыв, старт и печать атак.
 */
import { ref, type ComputedRef, type Ref, type ShallowRef } from 'vue';
import type { HalfTwoSource, KeyEvent } from '../../engine/match';
import { clearGoal, type Shown } from './effects';
import type { PenaltyFlow } from './penaltyFlow';
import { feed, keyEventOf, type Run, type UiAction } from './run';

/** Живая обратная связь клавиатуры матча (073 Т2): фактически нажатая неверная клавиша и предупреждения Caps Lock / Numpad. */
export interface MatchKeyFeedback {
  wrongCode: string | null;
  wrongKey: string | null;
  wrongSeq: number;
  capsLock: boolean;
  numpad: boolean;
}

const emptyFeedback = (): MatchKeyFeedback => ({
  wrongCode: null,
  wrongKey: null,
  wrongSeq: 0,
  capsLock: false,
  numpad: false,
});

/** Реактивный канал обратной связи клавиатуры матча (читает `MatchScene.vue`, сбрасывается при размонтировании). */
export const matchKeyFeedback = ref<MatchKeyFeedback>(emptyFeedback());

/** Сброс состояния обратной связи (между матчами и в тестах). */
export function resetMatchKeyFeedback(): void {
  matchKeyFeedback.value = emptyFeedback();
}

const NUMPAD_LOCATION = typeof KeyboardEvent !== 'undefined' ? KeyboardEvent.DOM_KEY_LOCATION_NUMPAD : 3;

/** Безопасная проверка состояния Caps Lock по KeyboardEvent (включая моки без getModifierState). */
export function isCapsLock(e: Pick<KeyboardEvent, 'getModifierState'>): boolean {
  return typeof e.getModifierState === 'function' ? e.getModifierState('CapsLock') : false;
}

/** Распознаёт нажатие с правой цифровой панели (Numpad) по location или коду клавиши. */
export function isNumpadEvent(e: Pick<KeyboardEvent, 'code' | 'location'>): boolean {
  return e.location === NUMPAD_LOCATION || e.code.startsWith('Numpad');
}

export interface MatchKeyDeps {
  run: ShallowRef<Run | null>;
  started: Ref<boolean>;
  finished: Ref<boolean>;
  phase: ComputedRef<string>;
  flow: Ref<PenaltyFlow | null>;
  shown: Ref<Shown>;
  seriesActive: ComputedRef<boolean>;
  warmOpen: ComputedRef<boolean>;
  learnActive: ComputedRef<boolean>;
  soundOn: Ref<boolean>;
  now: () => number;
  act: (action: UiAction) => void;
  start: () => void;
  secondHalf: (source?: HalfTwoSource, repeat?: boolean) => void;
  answerPenalty: () => void;
  afterPenalty: () => void;
  /** Время перехода пенальти в вердикт (мс): защита `PENALTY_ENTER_GUARD_MS` от удержания Enter (Момент 8, 13.12). */
  penaltyDoneAt?: () => number;
  seriesPress: (ev: KeyEvent, muted: boolean) => void;
  applyFeed: (out: ReturnType<typeof feed>, kicked: boolean, meta: { goalText: string | null; prevScore: number | null }) => void;
  /** Опциональный наблюдатель обратной связи клавиатуры (ошибки, Caps Lock, Numpad). */
  onFeedback?: (fb: MatchKeyFeedback) => void;
}

/** Защита от случайного пролистывания вердикта пенальти тем же удержанным Enter, которым отправили ответ (Момент 8, 13.12). */
export const PENALTY_ENTER_GUARD_MS = 250;

/** Клавиши листа пенальти: Enter — ответить / дальше (с защитой 250 мс), физический Space после ответа — дальше, Esc — пауза. */
function penaltyKey(e: KeyboardEvent, f: PenaltyFlow, deps: MatchKeyDeps): void {
  const onButton = typeof HTMLButtonElement !== 'undefined' && e.target instanceof HTMLButtonElement && e.target.dataset.act !== undefined;
  if (e.key === 'Escape') {
    e.preventDefault();
    deps.act('esc');
    return;
  }
  if (f.stage === 'done') {
    const isSpace = e.code === 'Space' || e.key === ' ';
    const isEnter = e.key === 'Enter';
    if (isSpace || isEnter) {
      e.preventDefault();
      if (e.repeat) return;
      if (isEnter && deps.penaltyDoneAt !== undefined && deps.now() - deps.penaltyDoneAt() < PENALTY_ENTER_GUARD_MS) return;
      deps.afterPenalty();
    }
    return;
  }
  if (e.key === 'Enter' && !onButton) {
    e.preventDefault();
    if (!e.repeat) deps.answerPenalty();
  }
}

/** Клавиши серии ударов Кубка. */
function seriesKeyDown(e: KeyboardEvent, r: Run, deps: MatchKeyDeps): void {
  if (e.defaultPrevented) return;
  if (e.key === 'Escape') {
    if (r.overlay === 'none') {
      e.preventDefault();
      deps.act('esc');
    }
    return;
  }
  if (r.overlay !== 'none') return;
  const ev = keyEventOf({ code: e.code, key: e.key, repeat: e.repeat, ctrlKey: e.ctrlKey, altKey: e.altKey, metaKey: e.metaKey, caps: isCapsLock(e) }, deps.now());
  if (!ev || ev.type !== 'key') return;
  e.preventDefault();
  deps.seriesPress(ev, !deps.soundOn.value);
}

/** Создаёт обработчик keydown экрана матча. */
export function createMatchKeyHandler(deps: MatchKeyDeps): (e: KeyboardEvent) => void {
  return (e: KeyboardEvent): void => {
    const r = deps.run.value;
    if (r && deps.seriesActive.value) return seriesKeyDown(e, r, deps);
    if (e.defaultPrevented || !r || deps.finished.value || deps.warmOpen.value || deps.learnActive.value) return;
    if (deps.flow.value !== null && r.overlay === 'none') {
      penaltyKey(e, deps.flow.value, deps);
      return;
    }
    if (e.key === 'Escape') {
      if (r.overlay === 'none') {
        e.preventDefault();
        deps.act('esc');
      }
      return;
    }
    if (r.overlay !== 'none') return;
    if (deps.phase.value === 'break') {
      if (e.key === 'Enter') {
        e.preventDefault();
        deps.secondHalf('keyboard', e.repeat);
      }
      return;
    }
    if (typeof HTMLButtonElement !== 'undefined' && e.target instanceof HTMLButtonElement && (e.key === 'Enter' || e.key === ' ')) return;
    if (!deps.started.value) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        deps.start();
      }
      return;
    }
    const caps = isCapsLock(e);
    const numpad = isNumpadEvent(e);
    const prevFb = matchKeyFeedback.value;
    const emitFb = (next: MatchKeyFeedback): void => {
      matchKeyFeedback.value = next;
      deps.onFeedback?.(next);
    };
    if (e.code === 'CapsLock' || e.key === 'CapsLock') {
      if (prevFb.capsLock !== caps) emitFb({ ...prevFb, capsLock: caps });
      return;
    }
    const ev = keyEventOf({ code: e.code, key: e.key, repeat: e.repeat, ctrlKey: e.ctrlKey, altKey: e.altKey, metaKey: e.metaKey, caps }, deps.now());
    if (!ev) {
      if (numpad && e.code !== 'NumpadEnter' && !prevFb.numpad) emitFb({ ...prevFb, capsLock: caps, numpad: true });
      else if (prevFb.capsLock !== caps) emitFb({ ...prevFb, capsLock: caps });
      return;
    }
    e.preventDefault();
    if (deps.shown.value.shout === 'goal') deps.shown.value = clearGoal(deps.shown.value);
    const before = r.state;
    const scoredLine = before.phase !== 'idle' ? before.typing?.text ?? null : null;
    const prevMe = before.phase !== 'idle' ? before.score.me : null;
    const out = feed(r, ev);
    const afterTyping = out.run.state.phase !== 'idle' ? out.run.state.typing : null;
    const isMiss = out.effects.some((ef) => ef.kind === 'sound' && ef.sound === 'miss') || afterTyping?.last === 'error';
    const isOk = afterTyping?.last === 'ok';
    const nextFb: MatchKeyFeedback = {
      wrongCode: isMiss ? e.code : prevFb.wrongCode,
      wrongKey: isMiss ? e.key : prevFb.wrongKey,
      wrongSeq: isMiss ? prevFb.wrongSeq + 1 : prevFb.wrongSeq,
      capsLock: afterTyping?.hint === 'caps' ? true : caps,
      numpad: numpad || afterTyping?.hint === 'numpad' ? true : isOk ? false : prevFb.numpad,
    };
    if (isMiss || nextFb.capsLock !== prevFb.capsLock || nextFb.numpad !== prevFb.numpad) emitFb(nextFb);
    const kicked = before.phase === 'warmup' && out.run.state.phase !== 'idle' && (out.run.state.phase !== 'warmup' || out.run.state.at !== before.at);
    deps.applyFeed(out, kicked, { goalText: scoredLine, prevScore: prevMe });
  };
}
