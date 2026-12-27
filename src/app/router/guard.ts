/**
 * Охрана входа на переходе (063 design §1): спрашивает чистую `enter` и выполняет ответ.
 * Адреса `/dev/*` (лист сверки, только в разработке) и стенд кадра `/f/…` (069, только в канале /next/) охране не подчиняются. `help` и `pack` экранов пока не имеют
 * (окна — Т11, `usePack` — Т5): вход есть, плашку рисует оболочка по `status`. `phone` — «телефон без клавиатуры»
 * (`app/phone/device.ts`): тогда сохранение не читается совсем.
 */
import { enter, isFrameRoute, type EntryInput } from '../../engine/players/entry';

export interface EntrySource {
  entryState(): Pick<EntryInput, 'device' | 'players' | 'tabPid' | 'player'>;
  /** Есть у Session; простые источники охраны без разделов считаются уже настроенными. */
  firstRun?(): boolean;
  choose(pid: string): Promise<void>;
}

/** `true` — пускаем; строка — перенаправление (адрес без `#`); `false` — переход отменён (идёт окно сбоя). */
export async function guardRoute(to: { path: string; fullPath: string }, src: EntrySource, crashed: () => boolean, phone: () => boolean = () => false, locked: (path: string) => Promise<boolean> = () => Promise.resolve(false)): Promise<boolean | string> {
  if (to.path.startsWith('/dev/') || isFrameRoute(`#${to.path}`)) return true;
  // выбор единственного игрока меняет состояние — спрашиваем заново; больше трёх кругов не бывает
  for (let round = 0; round < 3; round++) {
    const isPhone = phone();
    // на телефоне хранилище не читаем: `enter` отвечает до сохранения, заглушка нужна только типу
    const state = isPhone ? { device: 'absent' as const, players: [], tabPid: undefined, player: 'none' as const } : src.entryState();
    const answer = enter({ ...state, firstRun: isPhone ? false : (src.firstRun?.() ?? false), pack: 'ok', route: `#${to.fullPath}`, crash: crashed(), phone: isPhone });
    switch (answer.kind) {
      case 'stay':
        // закрытое здание по прямому адресу — на Дом (071 Т11, ТЗ-1.9); игрок уже выбран, сохранение читается
        return (await locked(to.path)) ? '/home' : true;
      case 'help':
      case 'pack':
        return true;
      case 'crash':
        return false;
      case 'go': {
        const dest = answer.to.replace(/^#/, '');
        if (dest === '/who' && to.fullPath !== '' && to.fullPath !== '/' && to.fullPath !== '/home' && !to.path.startsWith('/who') && !to.path.startsWith('/start')) {
          return `/who?next=${encodeURIComponent(to.fullPath)}`;
        }
        return dest;
      }
      case 'choose':
        await src.choose(answer.pid);
    }
  }
  return true;
}
