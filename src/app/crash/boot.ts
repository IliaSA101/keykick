/**
 * Перехват ставится при оценке этого модуля. Он — ПЕРВЫЙ импорт `src/main.ts`: бросок при оценке App.vue или роутера
 * попадает уже в слушатель, а не в белый экран (К6, ТЗ-12.14). Сеанс игрока сюда не импортируется;
 * единственное обращение к хранилищу в игре — безопасная метка «На главную»; на изолированном стенде хранилище не читается и не пишется.
 */
import { isFrameRoute } from '../../engine/players/entry';
import { channelOf } from '../../engine/release/keys';
import { APP_VERSION } from '../../engine/save/envelope';
import { browserSession, crashHomeKey, createKeyValue } from '../save/storage';
import { createCrash, type CrashTarget } from './crash';
import { goHomeNow, readHomeMark, rememberHome } from './home';

const session = createKeyValue(browserSession());
const homeKey = crashHomeKey(Number(APP_VERSION.split('.')[0]), channelOf(import.meta.env.BASE_URL));
const frameRoute = __NEXT_TOOLS__ && isFrameRoute(globalThis.location.hash);

export const crash = createCrash({
  now: () => Date.now(),
  origin: window.location.origin,
  goHome: (at) => {
    if (!frameRoute) rememberHome(session, homeKey, at);
    goHomeNow(window); // не `location.hash = …`: роутер откатит переход при сбое (home.ts)
  },
});
if (!frameRoute) crash.restoreLastHome(readHomeMark(session, homeKey, Date.now()));

// Окно подходит по смыслу (`error`, `unhandledrejection`); типы событий DOM уже, чем «любое событие» фабрики, поэтому приведение.
crash.listen(window as unknown as CrashTarget);
