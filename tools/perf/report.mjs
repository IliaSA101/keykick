// Генератор Markdown-отчёта производительности (tools/perf/report.mjs, параметризован под --out в 075 Т7).

const NORM_TIME_MS = 5000;
const NORM_BYTES = 1.5 * 1024 * 1024;

/** Форматирует байты в КБ или МБ по-русски. */
export function fmtBytes(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2).replace('.', ',')} МБ`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1).replace('.', ',')} КБ`;
  return `${bytes} Б`;
}

/** Форматирует миллисекунды в мс или с. */
export function fmtMs(ms) {
  if (ms === null || ms === undefined) return '—';
  if (ms >= 1000) return `${(ms / 1000).toFixed(2).replace('.', ',')} с`;
  return `${Math.round(ms)} мс`;
}

/** Разбирает ключевые метрики из предыдущего Markdown-отчёта (например, 2026-12-cycle6-perf.md) для таблицы сравнения. */
export function parseBaselineReport(mdText) {
  if (!mdText) return null;
  const commit = mdText.match(/- \*\*Коммит:\*\* `([^`]+)`/)?.[1] ?? 'prev';
  const assetsGzip = mdText.match(/`assets\/` \(JS\+CSS\) — [^/\n]+\/ ([^\n]+)/)?.[1]?.trim() ?? '—';
  const coldReqs10 = mdText.match(/\| Число сетевых запросов \| — \| (\d+) \| (\d+) \|/)?.[1] ?? '—';
  const hasTasksInCold = /\/assets\/tasks-.*\.js/.test(
    mdText.split('### 4.1.')[1]?.split('### 4.2.')[0] ?? '',
  );

  const summaryRows = new Map();
  const sec2 = mdText.split('## 2.')[1]?.split('## 3.')[0] ?? '';
  for (const line of sec2.split('\n')) {
    if (!line.startsWith('| ') || line.includes('---') || line.includes('Сценарий |')) continue;
    const cols = line
      .split('|')
      .slice(1, -1)
      .map((c) => c.trim());
    if (cols.length >= 4) {
      summaryRows.set(cols[0], { p10: cols[1], p20: cols[2], pInf: cols[3] });
    }
  }
  const pickRow = (prefix) => {
    for (const [k, v] of summaryRows.entries()) {
      if (k.startsWith(prefix)) return v;
    }
    return null;
  };

  return {
    commit,
    assetsGzip,
    coldReqs10,
    hasTasksInCold,
    coldSplash: pickRow('1а.'),
    coldHome: pickRow('1б.'),
    warmF5: pickRow('2.'),
    homeToMap: pickRow('3.1.'),
    mapToMatchMixed: pickRow('3.2.'),
    matchToBase: pickRow('3.3.'),
    baseToMini: pickRow('3.4.'),
    miniToSchool: pickRow('3.5.'),
  };
}

/** Собирает топ-N самых тяжёлых уникальных ресурсов из массива ресурсов. */
function topResources(resources, limit = 10) {
  const byPath = new Map();
  for (const r of resources) {
    if (r.transferBytes <= 0) continue;
    const prev = byPath.get(r.path);
    if (!prev || r.transferBytes > prev.transferBytes) byPath.set(r.path, r);
  }
  return Array.from(byPath.values())
    .sort((a, b) => b.transferBytes - a.transferBytes)
    .slice(0, limit);
}

/** Генерирует предметные выводы и рекомендации на основе реальных замеров. */
function buildRecommendations(results, coldHome10, topCold, topAll) {
  const lines = [];
  const homeBytes = coldHome10.transferBytes;
  const homeMs = coldHome10.wallMs;
  const prof10 = results.profiles.find((p) => p.id === '10mbps');
  const profInf = results.profiles.find((p) => p.id === 'unlimited');

  if (homeBytes > NORM_BYTES) {
    const over = fmtBytes(homeBytes - NORM_BYTES);
    lines.push(
      `1. **Снизить сетевой вес холодного входа на Дом (перевес ${over} относительно 1,50 МБ из 059-В8):** главные вкладчики — \`${topCold.slice(0, 3).map((r) => `${r.path} (${fmtBytes(r.transferBytes)})`).join('`, `')}\`.`,
    );
  } else {
    lines.push(
      `1. **Сетевой вес холодного Дома укладывается в норматив 059-В8 (${fmtBytes(homeBytes)} ≤ 1,50 МБ):** запас ${fmtBytes(NORM_BYTES - homeBytes)}; топ-3 ресурса Дома — \`${topCold.slice(0, 3).map((r) => `${r.path} — ${fmtBytes(r.transferBytes)}`).join('`, `')}\`.`,
    );
  }

  if (homeMs > NORM_TIME_MS) {
    lines.push(
      `2. **Ускорить холодный старт на 10 Мбит/с (${fmtMs(homeMs)} > 5,00 с):** сеть ${fmtMs(coldHome10.netMs)}, CPU/рендер ${fmtMs(coldHome10.cpuMs)} (TBT ${fmtMs(coldHome10.tbtMs)}).`,
    );
  } else {
    lines.push(
      `2. **Время холодного старта до Дома на 10 Мбит/с укладывается в норматив 059-В8 (${fmtMs(homeMs)} ≤ 5,00 с):** запас составляет ${fmtMs(NORM_TIME_MS - homeMs)}.`,
    );
  }

  const chunkLabel = results.build?.tasksChunkFile ? `\`${results.build.tasksChunkFile}\`` : '`tasks-*.js`';
  const allCleanCold = results.profiles.every(
    (p) =>
      p.coldHygiene &&
      p.coldHygiene.tasksCount === 0 &&
      p.coldHygiene.oggCount === 0 &&
      (!p.coldSplashHygiene || (p.coldSplashHygiene.tasksCount === 0 && p.coldSplashHygiene.oggCount === 0)),
  );
  if (allCleanCold) {
    lines.push(
      `3. **Гигиена холодного старта (\`#/\` и \`#/home\`) подтверждена (075 Т4):** ни ленивый JSON-банк олимпиадных задач ${chunkLabel}, ни треки фоновой музыки \`*.ogg\` не запрашиваются (включая стартовавшие \`inflight\`-запросы) ни на Заставке \`#/\`, ни на холодном входе \`#/home\` во всех профилях (\`10 / 20 / ∞ Мбит/с\`).`,
    );
  }

  const direct10 = prof10.spa.find((s) => s.id === 'map-to-match-direct');
  const directInf = profInf.spa.find((s) => s.id === 'map-to-match-direct');
  const bus10 = prof10.spa.find((s) => s.id === 'map-bus-5s');
  if (direct10) {
    const postBus10 = bus10 ? Math.max(0, bus10.sample.wallMs - (bus10.meta?.busRideMs ?? 5000)) : null;
    lines.push(
      `4. **Фактическая готовность перехода «Карта → Матч» отделена от 5 с автобуса:** чистая готовность сцены и JSON-банка задач ${chunkLabel} при мгновенном пропуске автобуса составляет **${fmtMs(direct10.sample.wallMs)}** на \`10 Мбит/с\` (сцена ${fmtMs(direct10.meta?.sceneMs)}, задачи ${fmtMs(direct10.meta?.tasksMs)}, сеть ${fmtBytes(direct10.sample.transferBytes)}, TBT ${fmtMs(direct10.sample.tbtMs)}) и **${fmtMs(directInf?.sample.wallMs)}** на \`∞\` (TBT ${fmtMs(directInf?.sample.tbtMs)}). В отдельном замере штатной 5 с поездки автобуса (шаг \`3.6\`, выполняется в конце цепочки SPA на уже тёплом кэше после шагов \`3.2–3.5\`: ${fmtMs(bus10?.sample.wallMs)}, TBT езды ${fmtMs(bus10?.sample.tbtMs)}) экран матча после автобуса открывается за **${fmtMs(postBus10)}**.`,
    );
  }

  const nonBusStepsInf = profInf.spa
    .filter((s) => s.id !== 'map-bus-5s')
    .concat([
      { label: 'Холодный Дом', sample: profInf.coldHome },
      { label: 'Тёплый F5', sample: profInf.warmF5 },
    ])
    .sort((a, b) => b.sample.maxLongTaskMs - a.sample.maxLongTaskMs);
  const maxLtStep = nonBusStepsInf[0];
  if (maxLtStep && maxLtStep.sample.maxLongTaskMs > 50) {
    lines.push(
      `5. **Пик Long Tasks (> 50 мс) без учёта 5 с автобуса на профиле ∞:** шаг «${maxLtStep.label}» — пик ${fmtMs(maxLtStep.sample.maxLongTaskMs)} (TBT ${fmtMs(maxLtStep.sample.tbtMs)}, задач > 50 мс: ${maxLtStep.sample.longTaskCount}).`,
    );
  } else {
    lines.push(
      '5. **Главный поток свободен от длинных блокировок:** на профиле ∞ не зафиксировано существенных Long Tasks > 50 мс.',
    );
  }

  const topHeavyAll = topAll.filter((r) => r.transferBytes >= 150 * 1024);
  if (topHeavyAll.length > 0) {
    lines.push(
      `6. **Крупные ресурсы > 150 КБ по всей цепочке SPA (${topHeavyAll.length} шт.):** \`${topHeavyAll.slice(0, 4).map((r) => `${r.path} (${fmtBytes(r.transferBytes)})`).join('`, `')}\` — тяжёлые медиафайлы подгружаются после старта критического экрана.`,
    );
  }

  return lines.join('\n');
}

/** Собирает секцию сравнения с базовым замером предыдущего цикла (Цикл 6). */
function buildComparisonSection(results, baseline, compareRel) {
  if (!baseline) return '';
  const p10 = results.profiles.find((p) => p.id === '10mbps');
  const p20 = results.profiles.find((p) => p.id === '20mbps');
  const pInf = results.profiles.find((p) => p.id === 'unlimited');
  const cell = (s) => (s ? `${fmtMs(s.wallMs)} / ${fmtBytes(s.transferBytes)}` : '—');
  const findSpa = (prof, id) => prof.spa.find((s) => s.id === id)?.sample;

  const lines = [];
  lines.push(`## 3. Сравнение с Циклом 6 (\`${baseline.commit}\` → \`${results.meta.commit}\`)`);
  lines.push('');
  lines.push(
    `База сравнения: \`${compareRel ?? 'docs/analysis/perf/2026-12-cycle6-perf.md'}\` (коммит \`${baseline.commit}\`, \`assets/\` gzip: ${baseline.assetsGzip} → сейчас ${fmtBytes(results.build.assetsGzipBytes)}).`,
  );
  lines.push('');
  lines.push('| Показатель / сценарий | Цикл 6 (`10 / 20 / ∞ Мбит/с`) | Цикл 7 (`10 / 20 / ∞ Мбит/с`) | Эффект доработок Цикла 7 |');
  lines.push('| --- | --- | --- | --- |');

  if (baseline.coldSplash) {
    lines.push(
      `| 1а. Холодная Заставка \`#/\` | ${baseline.coldSplash.p10} · ${baseline.coldSplash.p20} · ${baseline.coldSplash.pInf} | ${cell(p10.coldSplash)} · ${cell(p20.coldSplash)} · ${cell(pInf.coldSplash)} | Стабильный лёгкий первый вход |`,
    );
  }
  if (baseline.coldHome) {
    const tasksNow = p10.coldHygiene ? `**${p10.coldHygiene.tasksCount} запр.**` : '—';
    const oggNow = p10.coldHygiene ? `**${p10.coldHygiene.oggCount} запр.**` : '—';
    const reqNote = `запросы на 10 Мбит/с: ${baseline.coldReqs10} → ${p10.coldHome.networkRequests}; \`tasks-*.js\` в холодном \`#/home\`: ${baseline.hasTasksInCold ? 'загружался (~46,2 КБ)' : 'нет'} → ${tasksNow}; \`.ogg\`: ${oggNow}`;
    lines.push(
      `| 1б. Холодный Дом \`#/home\` | ${baseline.coldHome.p10} · ${baseline.coldHome.p20} · ${baseline.coldHome.pInf} | **${cell(p10.coldHome)}** · ${cell(p20.coldHome)} · ${cell(pInf.coldHome)} | ${reqNote} |`,
    );
  }
  if (baseline.warmF5) {
    lines.push(
      `| 2. Тёплый \`F5\` \`#/home\` | ${baseline.warmF5.p10} · ${baseline.warmF5.p20} · ${baseline.warmF5.pInf} | ${cell(p10.warmF5)} · ${cell(p20.warmF5)} · ${cell(pInf.warmF5)} | Горячий HTTP-кэш (\`304/disk cache\`) + IDB |`,
    );
  }
  if (baseline.homeToMap) {
    lines.push(
      `| 3.1. SPA: Дом → Карта | ${baseline.homeToMap.p10} · ${baseline.homeToMap.p20} · ${baseline.homeToMap.pInf} | ${cell(findSpa(p10, 'home-to-map'))} · ${cell(findSpa(p20, 'home-to-map'))} · ${cell(findSpa(pInf, 'home-to-map'))} | Быстрое открытие карты дворов |`,
    );
  }
  if (baseline.mapToMatchMixed) {
    const d10 = findSpa(p10, 'map-to-match-direct');
    const d20 = findSpa(p20, 'map-to-match-direct');
    const dInf = findSpa(pInf, 'map-to-match-direct');
    const b10 = p10.spa.find((s) => s.id === 'map-bus-5s');
    const post10 = b10 ? Math.max(0, b10.sample.wallMs - (b10.meta?.busRideMs ?? 5000)) : 0;
    lines.push(
      `| 3.2. SPA: Карта → Матч (готовность без автобуса vs смешанный замер Ц6) | ${baseline.mapToMatchMixed.p10} · ${baseline.mapToMatchMixed.p20} · ${baseline.mapToMatchMixed.pInf} *(включал 5 с автобуса)* | **${cell(d10)}** · **${cell(d20)}** · **${cell(dInf)}** *(TBT: ${fmtMs(d10?.tbtMs)} / ${fmtMs(d20?.tbtMs)} / ${fmtMs(dInf?.tbtMs)})* | Чистая готовность сцены + JSON-банка \`tasks-*.js\` отделена от 5 с автобуса; в шаге 3.6 (тёплый кэш) после 5 с поездки матч открывается за ${fmtMs(post10)} |`,
    );
  }
  if (baseline.matchToBase) {
    lines.push(
      `| 3.3. SPA: Матч → База | ${baseline.matchToBase.p10} · ${baseline.matchToBase.p20} · ${baseline.matchToBase.pInf} | ${cell(findSpa(p10, 'match-to-base'))} · ${cell(findSpa(p20, 'match-to-base'))} · ${cell(findSpa(pInf, 'match-to-base'))} | Переход в Тренировочную базу |`,
    );
  }
  if (baseline.baseToMini) {
    lines.push(
      `| 3.4. SPA: База → Мини-футбол | ${baseline.baseToMini.p10} · ${baseline.baseToMini.p20} · ${baseline.baseToMini.pInf} | ${cell(findSpa(p10, 'base-to-mini'))} · ${cell(findSpa(p20, 'base-to-mini'))} · ${cell(findSpa(pInf, 'base-to-mini'))} | Открытие мини-игры \`#/base/mini\` |`,
    );
  }
  if (baseline.miniToSchool) {
    lines.push(
      `| 3.5. SPA: Мини-игра → Школа | ${baseline.miniToSchool.p10} · ${baseline.miniToSchool.p20} · ${baseline.miniToSchool.pInf} | ${cell(findSpa(p10, 'mini-to-school'))} · ${cell(findSpa(p20, 'mini-to-school'))} · ${cell(findSpa(pInf, 'mini-to-school'))} | Журнал на 18 туров (банк \`tasks-*.js\` уже прогрет) |`,
    );
  }
  lines.push('');
  return lines.join('\n');
}

/** Собирает полный текст отчёта в формате Markdown. */
export function buildMarkdownReport(results, opts = {}) {
  const p10 = results.profiles.find((p) => p.id === '10mbps');
  const p20 = results.profiles.find((p) => p.id === '20mbps');
  const pInf = results.profiles.find((p) => p.id === 'unlimited');
  const baseline = parseBaselineReport(opts.baselineText ?? null);

  const timeOk = p10.coldHome.wallMs <= NORM_TIME_MS;
  const bytesOk = p10.coldHome.transferBytes <= NORM_BYTES;
  const hygieneOk = results.profiles.every(
    (p) =>
      (!p.coldHygiene || (p.coldHygiene.tasksCount === 0 && p.coldHygiene.oggCount === 0)) &&
      (!p.coldSplashHygiene || (p.coldSplashHygiene.tasksCount === 0 && p.coldSplashHygiene.oggCount === 0)),
  );
  const normStatus = timeOk && bytesOk && hygieneOk ? 'ВЫПОЛНЕН' : 'ТРЕБУЕТ ВНИМАНИЯ';

  const title = results.meta.title ?? 'Замер скорости загрузки и переходов SPA';
  const outArg = results.meta.outRel ? ` --out ${results.meta.outRel}` : '';

  const lines = [];
  lines.push(`# ${title}`);
  lines.push('');
  lines.push(`- **Дата прогона:** ${results.meta.date}`);
  lines.push(`- **Коммит:** \`${results.meta.commit}\``);
  lines.push(`- **Стенд:** \`node tools/perf/bench.mjs${outArg}\` (релизная сборка \`vite build\` → \`dist/\`, встроенный HTTP-сервер с \`gzip\`, \`ETag/304\`, \`Cache-Control\`, префикс \`/keykick/\`, порт \`127.0.0.1:${results.meta.port}\`)`);
  lines.push(`- **Среда:** ${results.meta.platform}, Node ${results.meta.node}, headless Chrome (Playwright + CDP \`Network.emulateNetworkConditions\`), окно \`1280×800\``);
  lines.push(`- **Сборка \`dist/\`:** всего файлов ${results.build.fileCount}, общий размер на диске ${fmtBytes(results.build.totalBytes)}, \`assets/\` (JS+CSS) — ${fmtBytes(results.build.assetsRawBytes)} сырых / ${fmtBytes(results.build.assetsGzipBytes)} gzip`);
  lines.push(`- **Ошибки прогона:** консоль — \`${results.errors.console}\`, исключения страницы — \`${results.errors.page}\`, упавшие сетевые запросы — \`${results.errors.failed}\``);
  lines.push('');

  lines.push('## 1. Проверка норматива `059-В8` и чистоты холодного старта `#/home` (`075 Т4`)');
  lines.push('');
  lines.push(`Итоговый статус: **${normStatus}**.`);
  lines.push('');
  lines.push('| Показатель | Норматив `059-В8` / `075 Т4` | Факт (`10 Мбит/с`, холодный Дом `#/home`) | Факт (`10 Мбит/с`, первый вход Заставка `#/`) | Статус |');
  lines.push('| --- | ---: | ---: | ---: | :---: |');
  lines.push(`| Время до готовности | ≤ 5,00 с | **${fmtMs(p10.coldHome.wallMs)}** | ${fmtMs(p10.coldSplash.wallMs)} | ${timeOk ? 'ОК' : 'ПРЕВЫШЕНИЕ'} |`);
  lines.push(`| Объём по сети (gzip) | ≤ 1,50 МБ | **${fmtBytes(p10.coldHome.transferBytes)}** | ${fmtBytes(p10.coldSplash.transferBytes)} | ${bytesOk ? 'ОК' : 'ПРЕВЫШЕНИЕ'} |`);
  lines.push(`| Число сетевых запросов | — | ${p10.coldHome.networkRequests} | ${p10.coldSplash.networkRequests} | — |`);
  if (p10.coldHygiene) {
    const fmtHyg = (count, bytes) => `${count} (${fmtBytes(bytes)})`;
    const tasksAllZero = results.profiles.every(
      (p) => p.coldHygiene.tasksCount === 0 && (!p.coldSplashHygiene || p.coldSplashHygiene.tasksCount === 0),
    );
    const oggAllZero = results.profiles.every(
      (p) => p.coldHygiene.oggCount === 0 && (!p.coldSplashHygiene || p.coldSplashHygiene.oggCount === 0),
    );
    const homeTasksCol = results.profiles.map((p) => fmtHyg(p.coldHygiene.tasksCount, p.coldHygiene.tasksBytes)).join(' / ');
    const homeOggCol = results.profiles.map((p) => fmtHyg(p.coldHygiene.oggCount, p.coldHygiene.oggBytes)).join(' / ');
    const splashTasksCol = p10.coldSplashHygiene
      ? results.profiles.map((p) => fmtHyg(p.coldSplashHygiene.tasksCount, p.coldSplashHygiene.tasksBytes)).join(' / ')
      : '—';
    const splashOggCol = p10.coldSplashHygiene
      ? results.profiles.map((p) => fmtHyg(p.coldSplashHygiene.oggCount, p.coldSplashHygiene.oggBytes)).join(' / ')
      : '—';
    lines.push(
      `| Запросы JSON-банка \`tasks-*.js\` на холодном старте (\`10/20/∞\`) | 0 запр. | **${homeTasksCol}** | ${splashTasksCol} | ${tasksAllZero ? 'ОК' : 'НАРУШЕНИЕ'} |`,
    );
    lines.push(
      `| Запросы фоновой музыки \`*.ogg\` на холодном старте (\`10/20/∞\`) | 0 запр. | **${homeOggCol}** | ${splashOggCol} | ${oggAllZero ? 'ОК' : 'НАРУШЕНИЕ'} |`,
    );
  }
  lines.push('');

  lines.push('## 2. Сводная таблица по 3 профилям сети × всем сценариям (холодный и тёплый кэш)');
  lines.push('');
  lines.push('| Сценарий | `10 Мбит/с` (время / сеть / TBT) | `20 Мбит/с` (время / сеть / TBT) | `∞` без лимита (время / сеть / TBT) |');
  lines.push('| --- | ---: | ---: | ---: |');

  const fmtCell = (s, meta) => {
    const base = `${fmtMs(s.wallMs)} / ${fmtBytes(s.transferBytes)} / TBT ${fmtMs(s.tbtMs)}`;
    if (meta?.busRideMs !== undefined) {
      const post = Math.max(0, s.wallMs - meta.busRideMs);
      return `${base} *(езда ${fmtMs(meta.busRideMs)} + матч ${fmtMs(post)})*`;
    }
    return base;
  };
  const addSummaryRow = (rowTitle, pick) => {
    const a = pick(p10);
    const b = pick(p20);
    const c = pick(pInf);
    lines.push(`| ${rowTitle} | ${fmtCell(a.sample, a.meta)} | ${fmtCell(b.sample, b.meta)} | ${fmtCell(c.sample, c.meta)} |`);
  };

  addSummaryRow('1а. Холодный первый вход (`/keykick/` → Заставка `#/`)', (p) => ({ sample: p.coldSplash }));
  addSummaryRow('1б. Холодный старт → Дом (`#/home`, пустой кэш + IDB)', (p) => ({ sample: p.coldHome }));
  addSummaryRow('2. Тёплый старт `F5` (`#/home`, тёплый кэш + IDB)', (p) => ({ sample: p.warmF5 }));
  for (let i = 0; i < p10.spa.length; i++) {
    const label = `3.${i + 1}. SPA: ${p10.spa[i].label}`;
    addSummaryRow(label, (p) => p.spa[i]);
  }
  lines.push('');

  const compSec = buildComparisonSection(results, baseline, results.meta.compareRel);
  let secNo = 3;
  if (compSec) {
    lines.push(compSec);
    secNo = 4;
  }

  lines.push(`## ${secNo}. Трёхкомпонентная декомпозиция (\`Сеть + IndexedDB + CPU / Long Tasks\`)`);
  lines.push('');
  lines.push('Методика разложения: `Сеть` — объединённая длительность активных сетевых интервалов CDP (без двойного счёта параллельных загрузок); `IndexedDB` — время открытия баз и операций `IDBObjectStore` внутри окна замера; `CPU / Canvas / WebP` — остаток времени до визуальной готовности экрана (`Итого − Сеть − IDB`, а для шага `3.6` отдельно вычтена фиксированная `5 с` анимация поездки автобуса); отдельно приведены `TBT` (Total Blocking Time) и пик `Long Task > 50 мс`.');
  lines.push('');

  for (const prof of results.profiles) {
    lines.push(`### Профиль: ${prof.title}`);
    lines.push('');
    lines.push('| Сценарий / шаг | Итого | Сеть (мс / байты / запр.) | IndexedDB (мс / вызовы) | CPU + Canvas + WebP | TBT / пик LT (>50 мс) |');
    lines.push('| --- | ---: | ---: | ---: | ---: | ---: |');

    const rows = [
      ['1а. Холодный вход → Заставка `#/`', prof.coldSplash, null],
      ['1б. Холодный старт → Дом `#/home`', prof.coldHome, null],
      ['2. Тёплый старт `F5` (`#/home`)', prof.warmF5, null],
      ...prof.spa.map((s, idx) => [`3.${idx + 1}. ${s.label}`, s.sample, s.meta]),
    ];

    for (const [name, s, meta] of rows) {
      const netCol = `${fmtMs(s.netMs)} / ${fmtBytes(s.transferBytes)} / ${s.networkRequests} (${s.cachedRequests} кэш)`;
      const idbCol = `${fmtMs(s.idbMs)} / ${s.idbCalls} (откр.: ${s.idbOpens})`;
      const ltCol = `${fmtMs(s.tbtMs)} / ${fmtMs(s.maxLongTaskMs)} (${s.longTaskCount} шт.)`;
      const cpuCol =
        meta?.busRideMs !== undefined
          ? `${fmtMs(Math.max(0, s.wallMs - meta.busRideMs - s.netMs - s.idbMs))} *(+ езда ${fmtMs(meta.busRideMs)})*`
          : fmtMs(s.cpuMs);
      lines.push(`| ${name} | **${fmtMs(s.wallMs)}** | ${netCol} | ${idbCol} | ${cpuCol} | ${ltCol} |`);
    }
    lines.push('');
  }

  const topCold = topResources(p10.coldHome.resources, 10);
  const allResources10 = [
    ...p10.coldHome.resources,
    ...p10.spa.flatMap((s) => s.sample.resources),
  ];
  const topAll = topResources(allResources10, 10);

  const topSecNo = secNo + 1;
  lines.push(`## ${topSecNo}. Топ-10 самых тяжёлых ресурсов`);
  lines.push('');
  lines.push(`### ${topSecNo}.1. Холодный старт Дома (\`#/home\`, \`10 Мбит/с\`)`);
  lines.push('');
  lines.push('| # | Ресурс | Тип | Передано (gzip) | Время загрузки |');
  lines.push('| ---: | --- | --- | ---: | ---: |');
  topCold.forEach((r, idx) => {
    lines.push(`| ${idx + 1} | \`${r.path}\` | ${r.mime || '—'} | **${fmtBytes(r.transferBytes)}** | ${fmtMs(r.durationMs)} |`);
  });
  lines.push('');

  lines.push(`### ${topSecNo}.2. Вся цепочка прогона (\`Холодный Дом + переходы SPA\`, \`10 Мбит/с\`)`);
  lines.push('');
  lines.push('| # | Ресурс | Тип | Передано (gzip) | Время загрузки |');
  lines.push('| ---: | --- | --- | ---: | ---: |');
  topAll.forEach((r, idx) => {
    lines.push(`| ${idx + 1} | \`${r.path}\` | ${r.mime || '—'} | **${fmtBytes(r.transferBytes)}** | ${fmtMs(r.durationMs)} |`);
  });
  lines.push('');

  lines.push(`## ${topSecNo + 1}. Выводы и рекомендации по результатам замера`);
  lines.push('');
  lines.push(buildRecommendations(results, p10.coldHome, topCold, topAll));
  lines.push('');

  return lines.join('\n');
}
