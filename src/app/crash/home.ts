/**
 * «На главную» из окна сбоя: адрес Дома ставится БЕЗ события навигации, затем перезагрузка (063 Т4, К6).
 * Присваивание `location.hash` будит роутер (popstate); охрана входа при сбое отвечает «отмена» (`guardRoute` → false),
 * и vue-router откатывает переход назад (`history.go(-1)`) — адрес снова `#/dev/kit…`, а отложенная перезагрузка
 * пропадает: кнопка «нажимается», но ничего не происходит. `replaceState` роутер не будит.
 */
import type { KeyValue } from '../save/storage';
import { AGAIN_WINDOW_MS } from './log';

export interface HomeEnv {
  history: { replaceState(state: unknown, unused: string, url: string): void };
  location: { reload(): void };
}

export function goHomeNow(win: HomeEnv): void {
  win.history.replaceState(null, '', '#/home');
  win.location.reload();
}

/** Запоминает «На главную» до перезагрузки; отказ хранилища не мешает уйти со сломанного экрана. */
export function rememberHome(storage: KeyValue, key: string, at: number): void {
  storage.write(key, String(at));
}

/** Восстанавливает свежую метку; устаревшую или битую стирает. Недоступное хранилище — как отсутствие метки. */
export function readHomeMark(storage: KeyValue, key: string, now: number): number | null {
  const got = storage.read(key);
  if (!got.ok) return null;
  const at = Number(got.value);
  if (Number.isFinite(at) && at > 0 && Math.abs(now - at) < AGAIN_WINDOW_MS) return at;
  storage.remove(key);
  return null;
}
