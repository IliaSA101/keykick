/** Общий порядок клавиатурных слоёв: обработчик срабатывает только у верхнего зарегистрированного слоя. */
export function createLayerStack() {
  const layers: object[] = [];
  const claimedAt = new WeakMap<object, number>();
  let sequence = 0;
  return {
    /** Над закрываемым слоем остался открытый позже него: ему принадлежит текущий фокус. */
    hasAbove(token: object): boolean {
      const at = claimedAt.get(token);
      const top = layers.at(-1);
      return at !== undefined && top !== undefined && (claimedAt.get(top) ?? 0) > at;
    },
    claim(token: object): void {
      const at = layers.indexOf(token);
      if (at >= 0) layers.splice(at, 1);
      layers.push(token);
      claimedAt.set(token, ++sequence);
    },
    release(token: object): void {
      const at = layers.indexOf(token);
      if (at >= 0) layers.splice(at, 1);
    },
    handle<T>(token: object, event: T, action: (event: T) => void): boolean {
      if (layers.at(-1) !== token) return false;
      action(event);
      return true;
    },
  };
}

/** Модалки и popover шапки делят один стек, иначе capture-подложка получает Esc/Tab первой. */
export const uiLayers = createLayerStack();
