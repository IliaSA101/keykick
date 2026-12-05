/** Общие обещания для запросов и транзакций IndexedDB; подпись ошибки задаёт журнал-владелец. */
export const wrap = <T>(req: IDBRequest<T>, label = 'idb'): Promise<T> =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error(label));
  });

export const done = (tx: IDBTransaction, label = 'idb'): Promise<void> =>
  new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error(`${label} tx`));
    tx.onabort = () => reject(tx.error ?? new Error(`${label} abort`));
  });
