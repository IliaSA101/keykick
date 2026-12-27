import { crash } from './app/crash/boot'; // ПЕРВЫМ: перехват ставится до App.vue и роутера (К6, ТЗ-12.14)
import { createApp } from 'vue';
import App from './App.vue';
import { openCrashDb, persistCrash } from './app/crash/idb';
import { phoneNow } from './app/phone/device';
import { router } from './app/router';
import { channelOf, setSession, useSession } from './app/save/session';
import { browserIdb, crashDbName } from './app/save/storage';
import { isFrameRoute, isParentRoute } from './engine/players/entry';
import { APP_VERSION } from './engine/save/envelope';
import { mountCrashWindow } from './screens/system/mountCrash';
import './styles/fonts.css';
import './styles/tokens.css';
import './styles/kit/index.css';

crash.setPresenter((view) => mountCrashWindow(crash, view));
const frameRoute = __NEXT_TOOLS__ && isFrameRoute(globalThis.location.hash);

// В игровых каналах: прошлые ошибки читаются из своей базы, накопленное до подписки сбрасывается туда первой подпиской.
// На изолированном стенде журнал остаётся только в памяти, база браузера не открывается.
// Нет IndexedDB или открытие не удалось — прежнее поведение: журнал остаётся только в памяти, игра не падает.
if (!frameRoute) void (async () => {
  try {
    const channel = channelOf(import.meta.env.BASE_URL);
    const major = Number(APP_VERSION.split('.')[0]);
    const db = await openCrashDb(browserIdb(), crashDbName(major, channel));
    if (db) await persistCrash(crash, db);
  } catch {
    // Постоянный журнал необязателен для игры; текущий журнал в памяти сохраняется.
  }
})();

// сеанс (устройство и игрок вкладки) открыт до монтирования: охране входа нужно знать, кто играет;
// страница родителя (#/parent) только смотрит: игрока не берёт, чтобы не запирать вкладку ребёнка (063-Р59)
// телефон без клавиатуры («Открой на компьютере», 059-В7) сохранения не читает и не пишет: сеанс откроет роутер, если окно станет компьютерным
// стенд кадра (`#/f/<код>`, 069; только под `__NEXT_TOOLS__`): сеанс браузера не открывается вовсе — на его месте пустой сеанс в памяти,
// свой сеанс из фикстуры стенд ставит сам; хранилище игрока на таком адресе не читается и не пишется
try {
  if (__NEXT_TOOLS__ && isFrameRoute(globalThis.location.hash)) setSession(await (await import('./screens/frame/frameSession')).blankSession());
  else if (!phoneNow()) await useSession().init({ look: isParentRoute(globalThis.location.hash) });
} catch (e) {
  crash.report('vue', e);
}

const app = createApp(App);
app.config.errorHandler = (err) => crash.report('vue', err);
app.use(router);
if (!crash.crashed()) app.mount('#app');
