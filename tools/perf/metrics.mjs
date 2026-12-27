// Сборщик метрик производительности: CDP-сеть + зонд IndexedDB и Long Tasks > 50 мс.

/** Профили сети для стенда (Момент 30, норматив 059-В8). */
export const NET_PROFILES = [
  {
    id: '10mbps',
    title: '10 Мбит/с (RTT 40 мс)',
    short: '10 Мбит/с',
    downloadBps: Math.floor((10 * 1024 * 1024) / 8),
    uploadBps: Math.floor((5 * 1024 * 1024) / 8),
    latencyMs: 40,
  },
  {
    id: '20mbps',
    title: '20 Мбит/с (RTT 20 мс)',
    short: '20 Мбит/с',
    downloadBps: Math.floor((20 * 1024 * 1024) / 8),
    uploadBps: Math.floor((10 * 1024 * 1024) / 8),
    latencyMs: 20,
  },
  {
    id: 'unlimited',
    title: 'Без лимита (∞)',
    short: '∞ (локально)',
    downloadBps: -1,
    uploadBps: -1,
    latencyMs: 0,
  },
];

/** Объединяет перекрывающиеся временные интервалы [start, end] в чистую длительность. */
export function unionIntervalMs(intervals) {
  if (!intervals.length) return 0;
  const sorted = intervals
    .filter((x) => Number.isFinite(x[0]) && Number.isFinite(x[1]) && x[1] > x[0])
    .sort((a, b) => a[0] - b[0]);
  if (!sorted.length) return 0;
  let total = 0;
  let [curStart, curEnd] = sorted[0];
  for (let i = 1; i < sorted.length; i++) {
    const [s, e] = sorted[i];
    if (s <= curEnd) {
      if (e > curEnd) curEnd = e;
    } else {
      total += curEnd - curStart;
      curStart = s;
      curEnd = e;
    }
  }
  return total + (curEnd - curStart);
}

/**
 * Внедряет в контекст браузера лёгкий зонд до загрузки скриптов приложения:
 * - обёртка над window.indexedDB.open и методами IDBObjectStore;
 * - PerformanceObserver для longtask (> 50 мс) и paint (FCP).
 */
export async function installPerfProbe(context) {
  await context.addInitScript(() => {
    const store = {
      idb: [],
      longTasks: [],
      fcpMs: null,
    };
    window.__kkPerf = store;

    const now = () => performance.now();

    // Наблюдатель Long Tasks > 50 мс.
    const PO = window.PerformanceObserver;
    if (typeof PO === 'function') {
      try {
        const ltObs = new PO((list) => {
          for (const e of list.getEntries()) {
            store.longTasks.push({
              start: e.startTime,
              dur: e.duration,
              name: e.name || 'self',
            });
          }
        });
        ltObs.observe({ type: 'longtask', buffered: true });
      } catch {}

      try {
        const pObs = new PO((list) => {
          for (const e of list.getEntries()) {
            if (e.name === 'first-contentful-paint' && store.fcpMs === null) {
              store.fcpMs = e.startTime;
            }
          }
        });
        pObs.observe({ type: 'paint', buffered: true });
      } catch {}
    }

    // Инструментация IndexedDB: open и операции хранилища.
    const idb = window.indexedDB;
    if (idb && typeof idb.open === 'function') {
      const origOpen = idb.open.bind(idb);
      idb.open = function wrappedOpen(name, version) {
        const start = now();
        const req = version === undefined ? origOpen(name) : origOpen(name, version);
        const done = (ok) => {
          const end = now();
          store.idb.push({ kind: 'open', name: String(name), start, end, dur: end - start, ok });
        };
        req.addEventListener('success', () => done(true), { once: true });
        req.addEventListener('error', () => done(false), { once: true });
        return req;
      };
    }

    const StoreProto = window.IDBObjectStore?.prototype;
    if (StoreProto) {
      for (const method of ['get', 'getAll', 'put', 'add', 'delete', 'count', 'openCursor']) {
        const orig = StoreProto[method];
        if (typeof orig !== 'function') continue;
        StoreProto[method] = function wrappedOp(...args) {
          const start = now();
          const req = orig.apply(this, args);
          if (req && typeof req.addEventListener === 'function') {
            const done = (ok) => {
              const end = now();
              store.idb.push({
                kind: method,
                name: String(this.name || ''),
                start,
                end,
                dur: end - start,
                ok,
              });
            };
            req.addEventListener('success', () => done(true), { once: true });
            req.addEventListener('error', () => done(false), { once: true });
          }
          return req;
        };
      }
    }
  });
}

/**
 * Подключает CDP-сессию к странице, включает эмуляцию сети и ведёт учёт запросов
 * в скользящем окне (сброс перед каждым замером).
 */
export async function attachCdpMetrics(context, page, profile) {
  const client = await context.newCDPSession(page);
  await client.send('Network.enable');
  await client.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: profile.latencyMs,
    downloadThroughput: profile.downloadBps,
    uploadThroughput: profile.uploadBps,
  });

  const inflight = new Map();
  let windowId = 0;
  let completed = [];
  let failed = [];
  const windowPaths = new Map();
  const pathWaiters = new Set();
  const consoleErrors = [];
  const pageErrors = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => {
    pageErrors.push(err instanceof Error ? err.message : String(err));
  });

  client.on('Network.requestWillBeSent', (e) => {
    inflight.set(e.requestId, {
      url: e.request.url,
      path: shortPath(e.request.url),
      windowId,
      startTs: e.timestamp * 1000,
      fromCache: false,
      status: 0,
      mime: '',
      transferBytes: 0,
    });
  });

  client.on('Network.requestServedFromCache', (e) => {
    const rec = inflight.get(e.requestId);
    if (rec) rec.fromCache = true;
  });

  client.on('Network.responseReceived', (e) => {
    const rec = inflight.get(e.requestId);
    if (!rec) return;
    rec.status = e.response.status;
    rec.mime = e.response.mimeType || '';
    if (e.response.fromDiskCache || e.response.fromServiceWorker) rec.fromCache = true;
  });

  client.on('Network.loadingFinished', (e) => {
    const rec = inflight.get(e.requestId);
    if (!rec) return;
    inflight.delete(e.requestId);
    const endTs = e.timestamp * 1000;
    const transferBytes = rec.fromCache ? 0 : Math.max(0, e.encodedDataLength || 0);
    const item = {
      url: rec.url,
      path: shortPath(rec.url),
      status: rec.status,
      mime: rec.mime,
      fromCache: rec.fromCache || transferBytes === 0,
      transferBytes,
      startTs: rec.startTs,
      endTs: Math.max(rec.startTs, endTs),
      durationMs: Math.max(0, endTs - rec.startTs),
    };
    completed.push(item);
    const donePerfMs = performance.now();
    windowPaths.set(item.path, donePerfMs);
    for (const w of [...pathWaiters]) {
      if (w.pattern.test(item.path)) w.resolve(donePerfMs);
    }
  });

  client.on('Network.loadingFailed', (e) => {
    const rec = inflight.get(e.requestId);
    inflight.delete(e.requestId);
    // Отменённые браузером предзагрузки/медиа не считаем провалом, если это явный canceled при уходе со страницы.
    if (e.canceled) return;
    failed.push({
      url: rec?.url ?? e.requestId,
      errorText: e.errorText || 'loadingFailed',
    });
  });

  return {
    client,
    resetWindow() {
      windowId++;
      completed = [];
      failed = [];
      windowPaths.clear();
      for (const w of [...pathWaiters]) w.cancel();
      pathWaiters.clear();
      consoleErrors.length = 0;
      pageErrors.length = 0;
    },
    waitResource(pattern, timeoutMs = 15_000) {
      for (const [p, doneAt] of windowPaths.entries()) {
        if (pattern.test(p)) return Promise.resolve(doneAt);
      }
      return new Promise((resolve) => {
        const entry = {
          pattern,
          resolve: (doneAt) => {
            clearTimeout(timer);
            pathWaiters.delete(entry);
            resolve(doneAt);
          },
          cancel: () => {
            clearTimeout(timer);
            pathWaiters.delete(entry);
            resolve(null);
          },
        };
        const timer = setTimeout(() => {
          pathWaiters.delete(entry);
          resolve(null);
        }, timeoutMs);
        pathWaiters.add(entry);
      });
    },
    snapshotNetwork() {
      const netItems = completed.filter((r) => !r.fromCache && r.transferBytes > 0);
      const cachedItems = completed.filter((r) => r.fromCache || r.transferBytes === 0);
      const transferBytes = netItems.reduce((sum, r) => sum + r.transferBytes, 0);
      const netSpanMs = unionIntervalMs(netItems.map((r) => [r.startTs, r.endTs]));
      const activeInflight = Array.from(inflight.values())
        .filter((r) => r.windowId === windowId)
        .map((r) => ({
          url: r.url,
          path: r.path,
          status: r.status,
          mime: r.mime,
          fromCache: r.fromCache,
          transferBytes: r.transferBytes,
        }));
      return {
        transferBytes,
        requestCount: completed.length,
        networkRequests: netItems.length,
        cachedRequests: cachedItems.length,
        netSpanMs,
        resources: completed.slice(),
        inflight: activeInflight,
        failed: failed.slice(),
        consoleErrors: consoleErrors.slice(),
        pageErrors: pageErrors.slice(),
      };
    },
  };
}

/** Укорачивает локальный URL до пути внутри /keykick/. */
function shortPath(rawUrl) {
  try {
    const u = new URL(rawUrl);
    return u.pathname;
  } catch {
    return rawUrl;
  }
}

/**
 * Снимает метрики браузерного зонда (IndexedDB, Long Tasks, DOM-готовность) в окне [sincePerfMs, now]
 * и объединяет их с сетевой сводкой CDP в 3-компонентную декомпозицию.
 */
export async function collectSample(page, cdp, sincePerfMs, wallMs) {
  const probe = await page.evaluate((since) => {
    const p = window.__kkPerf ?? { idb: [], longTasks: [], fcpMs: null };
    const idbWin = p.idb.filter((x) => x.end >= since);
    const ltWin = p.longTasks.filter((x) => x.start + x.dur >= since);
    const imgs = Array.from(document.querySelectorAll('img'));
    const decodedImages = imgs.filter((i) => i.complete && i.naturalWidth > 0).length;
    const canvases = document.querySelectorAll('canvas').length;
    const nav = performance.getEntriesByType('navigation')[0];
    return {
      now: performance.now(),
      fcpMs: p.fcpMs,
      dclMs: nav ? nav.domContentLoadedEventEnd : null,
      loadMs: nav ? nav.loadEventEnd : null,
      idb: idbWin,
      longTasks: ltWin,
      decodedImages,
      canvases,
    };
  }, sincePerfMs);

  const net = cdp.snapshotNetwork();
  const netMs = Math.min(wallMs, Math.round(net.netSpanMs));
  const idbMs = Math.min(
    Math.max(0, wallMs - netMs),
    Math.round(unionIntervalMs(probe.idb.map((x) => [x.start, x.end]))),
  );
  const idbRawMs = Math.round(probe.idb.reduce((s, x) => s + x.dur, 0));
  const cpuMs = Math.max(0, Math.round(wallMs - netMs - idbMs));

  let tbtMs = 0;
  let maxLongTaskMs = 0;
  let longTaskTotalMs = 0;
  for (const lt of probe.longTasks) {
    const d = lt.dur;
    longTaskTotalMs += d;
    if (d > maxLongTaskMs) maxLongTaskMs = d;
    if (d > 50) tbtMs += d - 50;
  }

  return {
    wallMs: Math.round(wallMs),
    fcpMs: probe.fcpMs === null ? null : Math.round(probe.fcpMs),
    netMs,
    idbMs,
    idbRawMs,
    idbCalls: probe.idb.length,
    idbOpens: probe.idb.filter((x) => x.kind === 'open').length,
    cpuMs,
    tbtMs: Math.round(tbtMs),
    longTaskCount: probe.longTasks.length,
    maxLongTaskMs: Math.round(maxLongTaskMs),
    longTaskTotalMs: Math.round(longTaskTotalMs),
    transferBytes: net.transferBytes,
    requestCount: net.requestCount,
    networkRequests: net.networkRequests,
    cachedRequests: net.cachedRequests,
    decodedImages: probe.decodedImages,
    canvases: probe.canvases,
    resources: net.resources,
    inflight: net.inflight,
    failed: net.failed,
    consoleErrors: net.consoleErrors,
    pageErrors: net.pageErrors,
  };
}

/** Строит регулярное выражение пути для точного имени файла чанка в /assets/. */
export function assetChunkPattern(fileName) {
  const escaped = fileName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`/assets/${escaped}(\\?|$)`);
}

/**
 * Проверяет отсутствие тяжёлого JSON-банка tasks-*.js и фоновой музыки *.ogg
 * как среди завершённых (resources), так и среди стартовавших незавершённых (inflight) запросов холодного старта.
 */
export function checkColdHomeHygiene(sample, tasksChunkRe) {
  const all = [...sample.resources, ...(sample.inflight ?? [])];
  const tasksRes = all.filter((r) => tasksChunkRe.test(r.path));
  const oggRes = all.filter((r) => /\.ogg(\?|$)/i.test(r.path));
  return {
    tasksCount: tasksRes.length,
    tasksBytes: tasksRes.reduce((s, r) => s + (r.transferBytes || 0), 0),
    tasksPaths: tasksRes.map((r) => r.path),
    oggCount: oggRes.length,
    oggBytes: oggRes.reduce((s, r) => s + (r.transferBytes || 0), 0),
    oggPaths: oggRes.map((r) => r.path),
  };
}

/** Собирает сводку консольных, страничных и сетевых ошибок по всем профилям прогона. */
export function collectErrors(profiles) {
  const consoleList = [];
  const pageList = [];
  const failedList = [];

  for (const p of profiles) {
    const samples = [
      [`${p.short} / Холодная заставка`, p.coldSplash],
      [`${p.short} / Холодный Дом`, p.coldHome],
      [`${p.short} / Тёплый F5`, p.warmF5],
      ...p.spa.map((s) => [`${p.short} / ${s.label}`, s.sample]),
    ];
    for (const [where, s] of samples) {
      for (const e of s.consoleErrors) consoleList.push(`${where}: ${e}`);
      for (const e of s.pageErrors) pageList.push(`${where}: ${e}`);
      for (const f of s.failed) failedList.push(`${where}: ${f.url} (${f.errorText})`);
    }
  }
  return {
    console: consoleList.length,
    page: pageList.length,
    failed: failedList.length,
    consoleList,
    pageList,
    failedList,
  };
}
