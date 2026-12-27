/** Capture-окно в общем стеке: пока открыт popover, окно клавиш не получает; без popover поведение прежнее. */
import { onBeforeUnmount, onMounted } from 'vue';
import { uiLayers } from './layerStack';

export function useLayerKeys(onLayerKey: (e: KeyboardEvent) => void): void {
  const layer = {};
  const onKey = (e: KeyboardEvent): void => void uiLayers.handle(layer, e, onLayerKey);
  onMounted(() => {
    uiLayers.claim(layer);
    globalThis.addEventListener('keydown', onKey, true);
  });
  onBeforeUnmount(() => {
    globalThis.removeEventListener('keydown', onKey, true);
    uiLayers.release(layer);
  });
}
