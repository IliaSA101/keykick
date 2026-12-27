/** Всплывающее меню у кнопки шапки: Esc с возвратом фокуса, щелчок мимо и уход фокуса закрывают. */
import { onUnmounted, ref, watch, type Ref } from 'vue';
import { cycleFocus } from '../panel/focusCycle';
import { uiLayers } from '../panel/layerStack';

export function usePopover(root: Ref<HTMLElement | null>, button: Ref<HTMLButtonElement | null>) {
  const open = ref(false);
  const layer = {};

  function close(back = false): void {
    open.value = false;
    if (back) button.value?.focus();
  }
  function onLayerKey(e: KeyboardEvent): void {
    if (e.key !== 'Escape' && e.key !== 'Tab') return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.key === 'Escape') {
      close(true);
      return;
    }
    cycleFocus(root.value, e);
  }
  function onKey(e: KeyboardEvent): void {
    uiLayers.handle(layer, e, onLayerKey);
  }
  function onDown(e: Event): void {
    if (!root.value?.contains(e.target as Node)) close();
  }
  function onFocusOut(e: FocusEvent): void {
    if (e.relatedTarget instanceof Node && !root.value?.contains(e.relatedTarget)) close();
  }
  function bind(on: boolean): void {
    const f = on ? globalThis.addEventListener : globalThis.removeEventListener;
    f('keydown', onKey, true);
    f('pointerdown', onDown, true);
  }
  watch(open, (on) => {
    bind(on);
    if (on) uiLayers.claim(layer);
    else uiLayers.release(layer);
  });
  onUnmounted(() => {
    bind(false);
    uiLayers.release(layer);
  });

  return { open, close, onFocusOut };
}
