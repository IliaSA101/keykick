/** Окно сбоя поверх всего: отдельное приложение Vue в своём узле; главное приложение прячется (014-Р8). */
import { createApp, h, type App } from 'vue';
import type { Crash, CrashView } from '../../app/crash/crash';
import { createCrashSaver, downloadReport } from '../../app/report/collect';
import CrashWindow from './CrashWindow.vue';

let shown: App | null = null;
let activeSave: (() => Promise<void>) | null = null;
let activeRender: (() => void) | null = null;
const subscribed = new WeakSet<Crash>();

export function mountCrashWindow(crash: Crash, view: CrashView): void {
  const main = document.getElementById('app');
  if (main) main.style.display = 'none';
  let node = document.getElementById('crash');
  if (!node) {
    node = document.createElement('div');
    node.id = 'crash';
    document.body.append(node);
  }
  let savedAs: string | null = null;
  const render = (): void => {
    if (shown) shown.unmount();
    shown = createApp({
      render: () => h(CrashWindow, { step: view.step, savedAs, onHome: () => crash.goHome(), onSaveFile: () => crash.requestSaveFile() }),
    });
    // Ошибка самого окна не должна уронить показ второй раз: пишем в журнал.
    shown.config.errorHandler = (e) => crash.report('vue', e);
    shown.mount(node);
  };
  const save = createCrashSaver(downloadReport, (name) => {
    savedAs = name;
    if (activeRender === render) render();
  });
  activeSave = save;
  activeRender = render;
  // Подписка одна на журнал; обработчик всегда зовёт saver текущего окна, а не копии старых окон.
  if (!subscribed.has(crash)) {
    subscribed.add(crash);
    crash.onSaveFile(() => void activeSave?.());
  }
  render();
}
