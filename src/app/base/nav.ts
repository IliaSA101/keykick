/**
 * 2D-клавиатурная навигация на Тренировочной базе `#/base` (077-Р1, Момент 7):
 * верхний ряд 5 игр на интерес ↔ сетка 2×4 учебных игр ↔ «Минута тренера».
 * Чистые функции переходов пропускают закрытые карточки; память последней запущенной игры живёт строго
 * в модульном `ref` (без веб-хранилища, `tests/guards.test.ts`) с откатом на `firstOpen` и отключением на стенде кадров.
 */
import { ref } from 'vue';
import { FUN_IDS, type FunId } from '../../engine/base/open';
import { firstOpen, type BaseScreenView } from './run';

export type BaseTarget =
  | { kind: 'fun'; id: FunId }
  | { kind: 'learn'; id: string }
  | { kind: 'minute' };

export type BaseNavDir = 'left' | 'right' | 'up' | 'down';

const lastLaunched = ref<BaseTarget | null>(null);

export function baseTargetKey(target: BaseTarget): string {
  if (target.kind === 'minute') return 'minute';
  return `${target.kind}:${target.id}`;
}

export function parseBaseTargetKey(raw: string | null | undefined): BaseTarget | null {
  if (!raw) return null;
  if (raw === 'minute') return { kind: 'minute' };
  if (raw.startsWith('fun:')) {
    const id = raw.slice(4) as FunId;
    return FUN_IDS.includes(id) ? { kind: 'fun', id } : null;
  }
  if (raw.startsWith('learn:')) {
    const id = raw.slice(6);
    return id.length > 0 ? { kind: 'learn', id } : null;
  }
  return null;
}

export function baseNavDirOf(key: string): BaseNavDir | null {
  if (key === 'ArrowLeft') return 'left';
  if (key === 'ArrowRight') return 'right';
  if (key === 'ArrowUp') return 'up';
  if (key === 'ArrowDown') return 'down';
  return null;
}

const BASE_NAV_BLOCK_SELECTOR = '[aria-modal="true"], .sound-menu, .kb-who-panel';

/**
 * Гард клавиатуры `#/base`: не перехватывает стрелки и Enter, если фокус в поле ввода,
 * внутри открытого поповера/модалки либо на странице открыта любая модалка `[aria-modal="true"]`.
 */
export function isBaseNavBlocked(
  target: EventTarget | null,
  doc: Pick<Document, 'querySelector'> | null | undefined = globalThis.document,
): boolean {
  if (
    (typeof HTMLInputElement !== 'undefined' && target instanceof HTMLInputElement)
    || (typeof HTMLTextAreaElement !== 'undefined' && target instanceof HTMLTextAreaElement)
    || (typeof HTMLSelectElement !== 'undefined' && target instanceof HTMLSelectElement)
  ) return true;
  if (typeof Element !== 'undefined' && target instanceof Element && target.closest(BASE_NAV_BLOCK_SELECTOR) !== null) return true;
  return Boolean(doc?.querySelector('[aria-modal="true"]'));
}

export function isBaseTargetOpen(view: BaseScreenView, target: BaseTarget, canMinute = true): boolean {
  if (target.kind === 'minute') return canMinute;
  if (target.kind === 'fun') return view.fun.some((f) => f.id === target.id && f.open);
  return view.learn.some((r) => r.id === target.id && r.open);
}

/** Стартовая цель экрана: первая открытая игра на интерес (`firstOpen`), иначе «Минута тренера», иначе первая открытая учебная. */
export function defaultBaseTarget(view: BaseScreenView, canMinute = true): BaseTarget | null {
  const fun = firstOpen(view);
  if (fun !== null) return { kind: 'fun', id: fun };
  if (canMinute) return { kind: 'minute' };
  const learn = view.learn.find((r) => r.open);
  return learn ? { kind: 'learn', id: learn.id } : null;
}

export function rememberBaseTarget(target: BaseTarget): void {
  lastLaunched.value = target;
}

export function resetBaseTarget(): void {
  lastLaunched.value = null;
}

/** Начальная цель при входе на `#/base`: последняя запущенная игра сеанса (если открыта и мы не на стенде кадров), иначе `defaultBaseTarget`. */
export function initialBaseTarget(view: BaseScreenView, canMinute = true, isStand = false): BaseTarget | null {
  const saved = lastLaunched.value;
  if (!isStand && saved !== null && isBaseTargetOpen(view, saved, canMinute)) return saved;
  return defaultBaseTarget(view, canMinute);
}

const funAt = (view: BaseScreenView, index: number): BaseTarget | null => {
  const item = view.fun[index];
  return item?.open ? { kind: 'fun', id: item.id } : null;
};

const firstFunBy = (view: BaseScreenView, order: readonly number[]): BaseTarget | null => {
  for (const i of order) {
    const hit = funAt(view, i);
    if (hit !== null) return hit;
  }
  return null;
};

const learnAt = (view: BaseScreenView, row: number, col: number): BaseTarget | null => {
  const item = view.learn[row * 2 + col];
  return item?.open ? { kind: 'learn', id: item.id } : null;
};

const firstLearnInCol = (view: BaseScreenView, col: number): BaseTarget | null => {
  const rows = Math.ceil(view.learn.length / 2);
  for (let r = 0; r < rows; r++) {
    const hit = learnAt(view, r, col);
    if (hit !== null) return hit;
  }
  return null;
};

const nearestLearnInCol = (view: BaseScreenView, col: number, nearRow: number): BaseTarget | null => {
  const rows = Math.ceil(view.learn.length / 2);
  let best: { target: BaseTarget; dist: number } | null = null;
  for (let r = 0; r < rows; r++) {
    const hit = learnAt(view, r, col);
    if (hit === null) continue;
    const dist = Math.abs(r - nearRow);
    if (best === null || dist < best.dist) best = { target: hit, dist };
  }
  return best?.target ?? null;
};

/** Таблица переходов `← → ↑ ↓` между верхним рядом 5 игр на интерес, сеткой `2×4` учебных игр и «Минутой тренера». */
export function moveBaseTarget(view: BaseScreenView, current: BaseTarget | null, dir: BaseNavDir, canMinute = true): BaseTarget | null {
  if (current === null || !isBaseTargetOpen(view, current, canMinute)) return defaultBaseTarget(view, canMinute);
  const minute: BaseTarget | null = canMinute ? { kind: 'minute' } : null;

  if (current.kind === 'fun') {
    const i = view.fun.findIndex((f) => f.id === current.id);
    if (dir === 'left') {
      for (let j = i - 1; j >= 0; j--) {
        const hit = funAt(view, j);
        if (hit !== null) return hit;
      }
      return current;
    }
    if (dir === 'right') {
      for (let j = i + 1; j < view.fun.length; j++) {
        const hit = funAt(view, j);
        if (hit !== null) return hit;
      }
      return current;
    }
    if (dir === 'down') {
      if (i >= 4) return minute ?? firstLearnInCol(view, 1) ?? firstLearnInCol(view, 0) ?? current;
      if (i <= 1) return firstLearnInCol(view, 0) ?? firstLearnInCol(view, 1) ?? minute ?? current;
      return firstLearnInCol(view, 1) ?? firstLearnInCol(view, 0) ?? minute ?? current;
    }
    return current;
  }

  if (current.kind === 'learn') {
    const idx = view.learn.findIndex((r) => r.id === current.id);
    const row = Math.floor(idx / 2);
    const col = idx % 2;
    const rows = Math.ceil(view.learn.length / 2);
    if (dir === 'left') return col === 1 ? (nearestLearnInCol(view, 0, row) ?? current) : current;
    if (dir === 'right') return col === 0 ? (nearestLearnInCol(view, 1, row) ?? minute ?? current) : (minute ?? current);
    if (dir === 'up') {
      for (let r = row - 1; r >= 0; r--) {
        const hit = learnAt(view, r, col);
        if (hit !== null) return hit;
      }
      return firstFunBy(view, col === 0 ? [0, 1, 2, 3, 4] : [2, 3, 1, 4, 0]) ?? current;
    }
    for (let r = row + 1; r < rows; r++) {
      const hit = learnAt(view, r, col);
      if (hit !== null) return hit;
    }
    for (let r = row + 1; r < rows; r++) {
      const hit = learnAt(view, r, 1 - col);
      if (hit !== null) return hit;
    }
    return current;
  }

  if (dir === 'left') return firstLearnInCol(view, 1) ?? firstLearnInCol(view, 0) ?? current;
  if (dir === 'up') return firstFunBy(view, [4, 3, 2, 1, 0]) ?? current;
  return current;
}
