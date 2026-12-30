/**
 * 078 Т1 (М1, М1б): газета при длинном/двухстрочном названии клуба («Мокрые Метеориты») на 1920 и 1024
 * и вёрстка блока «Проверка /next/» (единый белый стиль ссылки «В игру» и выравнивание «Код кадра»).
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vue from '@vitejs/plugin-vue';
import { createServer } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createSSRApp, h, type Component } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { paperFacts, type PaperIn } from '../../src/app/story/paperFacts';
import { paperView } from '../../src/app/story/paperView';
import { emptyCup } from '../../src/engine/cup';
import { emptyStory } from '../../src/engine/story/section';
import { styleLineCount } from '../guards/arch-v2.test';

const school = { knower: 0, grade: null, tours: [], emblem: 0, solved: [], level: {}, trainerSkip: [] };
const allPapers = Object.fromEntries(Array.from({ length: 8 }, (_, i) => [String(i + 1), { day: i + 2, shown: true }]));
const paperIn: PaperIn = {
  story: { ...emptyStory(), papers: allPapers },
  cup: emptyCup(),
  school,
  fans: 1200,
  goals: 34,
  played: 16,
  bestSpeed: 72,
  seed: 3,
};

let server: Awaited<ReturnType<typeof createServer>>;
let NewsSheet: Component;
let ProbeManualCard: Component;

beforeAll(async () => {
  server = await createServer({
    root: fileURLToPath(new URL('../..', import.meta.url)),
    configFile: false,
    plugins: [vue()],
    define: { __NEXT_TOOLS__: true },
    appType: 'custom',
    logLevel: 'silent',
    optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true, hmr: false, watch: null },
  });
  NewsSheet = (await server.ssrLoadModule('/src/components/story/NewsSheet.vue')).default as Component;
  ProbeManualCard = (await server.ssrLoadModule('/src/screens/probe/ProbeManualCard.vue')).default as Component;
});
afterAll(async () => void (await server.close()));

const renderSheet = (club: string, n: number, wide: boolean, silver = false): Promise<string> => {
  const facts = { ...paperFacts(n, paperIn), ...(silver ? { silver: true } : {}) };
  const view = paperView(facts, { club, city: 'Тверь', player: 'Саша', coach: 'Макс', lessonName: (k) => `урок-${k}` });
  return renderToString(createSSRApp({ render: () => h(NewsSheet, { view, wide, color: '#2f9a27' }) }));
};

describe('К13 М1 (078 Т1): NewsSheet при длинном/двухстрочном названии клуба на 1920 и 1024', () => {
  it('К13 М1: на <article class="nw-sheet"> стоят wide/narrow, dense для «Мокрые Метеориты» и long для >20 знаков; короткий «Прогресс» не затронут', async () => {
    // Ловит: отсутствие wide/narrow на NewsSheet, потерю уплотнения для 2-строчного клуба ≤ 20 знаков («Мокрые Метеориты») или слом короткого «Прогресс».
    const shortWide = await renderSheet('Прогресс', 1, true);
    expect(shortWide).toMatch(/class="nw-sheet wide"/);
    expect(shortWide).not.toMatch(/class="nw-sheet[^"]*\b(long|dense)\b/);

    const shortNarrow = await renderSheet('Прогресс', 1, false);
    expect(shortNarrow).toMatch(/class="nw-sheet narrow"/);

    for (const wide of [true, false]) {
      const mode = wide ? 'wide' : 'narrow';
      for (const n of [1, 2, 3, 4, 5, 6, 7, 8]) {
        const twoLine = await renderSheet('Мокрые Метеориты', n, wide);
        expect(twoLine).toMatch(new RegExp(`class="nw-sheet ${mode} dense\\b`));
        expect(twoLine).toContain('Знаток Двора');

        const over20 = await renderSheet('Команда Мокрые Метеориты Двора', n, wide);
        expect(over20).toMatch(new RegExp(`class="nw-sheet ${mode} long dense\\b`));
        expect(over20).toContain('nw-kick');
        expect(over20).toContain('Знаток Двора');
      }
      const silver = await renderSheet('Мокрые Метеориты', 8, wide, true);
      expect(silver).toMatch(new RegExp(`class="nw-sheet ${mode} dense deco-silver"`));
    }
  });

  it('К13 М1: NewsSheet.vue уплотняет wide и narrow в <style scoped> ≤ 180 строк, защищает .nw-n (min-height: 0) и держит шрифты >= 12px', () => {
    // Ловит: слабые селекторы, не перебивающие news.css, забытый min-height: 0 на .nw-n, кегль мельче 12px или перерост <style scoped>.
    const src = readFileSync(new URL('../../src/components/story/NewsSheet.vue', import.meta.url), 'utf8');
    expect(styleLineCount(src)).toBeLessThanOrEqual(180);
    expect(src).toContain('article.nw-sheet.wide:is(.long, .dense)');
    expect(src).toContain('article.nw-sheet.narrow:is(.long, .dense)');
    expect(src).toMatch(/\.nw-n\s*\{[^}]*min-height:\s*0/);
    const style = src.match(/<style scoped>([\s\S]*?)<\/style>/)?.[1] ?? '';
    const sizes = [...style.matchAll(/font-size:\s*([\d.]+)px/g)].map((m) => Number(m[1]));
    expect(sizes.length).toBeGreaterThan(0);
    expect(sizes.filter((s) => s < 12)).toEqual([]);
  });
});

describe('К13 М1б (078 Т1): вёрстка блока «Проверка /next/» (ProbeManualCard и ProbeBlock)', () => {
  it('К13 М1б: ссылка «В игру» сохраняет тег <a href="#/home"> и единый нейтральный белый стиль .key-btn.md.quiet', async () => {
    // Ловит: замену <a> на <button> (ломает e2e probe.spec.ts) или возврат синей плашки #eef3fc на ссылке «В игру».
    const html = await renderToString(
      createSSRApp({ render: () => h(ProbeManualCard, { order: ['ru.yard.ao'], names: { 'ru.yard.ao': 'а и о' }, busy: false }) }),
    );
    expect(html).toMatch(/<a\b[^>]*class="key-btn md quiet pr-go-chip"[^>]*href="#\/home"[^>]*>\s*В игру\s*<\/a>/);
    const cardSrc = readFileSync(new URL('../../src/screens/probe/ProbeManualCard.vue', import.meta.url), 'utf8');
    expect(cardSrc).not.toContain('#eef3fc');
  });

  it('К13 М1б: строка «Код кадра» и кнопок «Как на кадре» в ProbeBlock выровнена по нижнему краю (align-items: flex-end)', () => {
    // Ловит: просевшие относительно поля ввода кнопки «Как на кадре» при align-items: center.
    const blockSrc = readFileSync(new URL('../../src/screens/probe/ProbeBlock.vue', import.meta.url), 'utf8');
    expect(blockSrc).toContain('class="pa-row pr-frame-row"');
    expect(blockSrc).toMatch(/\.pr-frame-row\s*\{[^}]*align-items:\s*flex-end/);
  });
});
