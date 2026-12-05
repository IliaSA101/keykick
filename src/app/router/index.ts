/** Роутер — единственный в `app`, кто знает экраны (063-Р1). Хэш-адреса: F5 не даёт 404 на GitHub Pages. */
import { createRouter, createWebHashHistory } from 'vue-router';
import { isFrameRoute, isParentRoute } from '../../engine/players/entry';
import { crash } from '../crash/boot';
import { onRoute } from '../preload/browser';
import { phoneNow, watchPhone } from '../phone/device';
import { NEXT_TOOLS } from '../release/tools';
import { useSession } from '../save/session';
import { guardBreak } from '../break/guard';
import { guardRoute } from './guard';
import { houseLockedOf } from './houseLock';
import { routes } from './routes';

export const router = createRouter({ history: createWebHashHistory(), routes });

/** Сбой загрузки экрана — в перехват (тихую перезагрузку после выпуска добавит Т11 вместе с хранилищем метки). */
router.onError((e) => crash.report('vue', e));

/**
 * Сеанс открывается, когда вкладке нужна игра: на телефоне без клавиатуры `main.ts` его не открывал (экран «Открой на
 * компьютере» ничего не читает и не пишет). `init` — один раз за вкладку, повторный вызов отдаёт тот же ответ (063 Т12б).
 */
const openSession = (fullPath: string): Promise<void> => useSession().init({ look: isParentRoute(`#${fullPath}`) });

/** Замок здания по адресу (071 Т11): раздел игрока читаем из сеанса; игрока нет — адрес свободен. */
const houseLocked = (path: string): Promise<boolean> => houseLockedOf(useSession().player.value, new Date().toLocaleDateString('sv-SE'))(path);

/** Охрана входа (К9): телефон — «Открой на компьютере» до всего; первый запуск, «Кто играет?», родитель — по состоянию сохранения. */
router.beforeEach(async (to) => {
  // стенд кадра (069): сеанс в памяти поставил `main.ts` или стенд; сеанс браузера на этом адресе не открываем
  if (!phoneNow() && !(NEXT_TOOLS && isFrameRoute(`#${to.fullPath}`))) await openSession(to.fullPath);
  const session = useSession();
  const entered = await guardRoute(to, session, () => crash.crashed(), phoneNow, houseLocked);
  return entered === true ? guardBreak(to, session.break, Date.now) : entered;
});

/** Устройство сменилось (поворот планшета, подключили клавиатуру с мышью): охрана решает заново для текущего адреса. */
watchPhone(() => {
  const here = router.currentRoute.value;
  void (async () => {
    if (!phoneNow()) await openSession(here.fullPath);
    const session = useSession();
    const entered = await guardRoute(here, session, () => crash.crashed(), phoneNow, houseLocked);
    const to = entered === true ? guardBreak(here, session.break, Date.now) : entered;
    if (typeof to === 'string') await router.replace(to);
  })().catch((e: unknown) => crash.report('vue', e));
});

/** Фоновая догрузка графики соседних экранов (067 Т23): после перехода; сбой подготовки — не сбой игры. */
router.afterEach((to) => {
  void onRoute(String(to.name ?? ''), to.params, to.path).catch((e: unknown) => {
    if (import.meta.env.DEV) console.warn('art preload', e);
  });
});
