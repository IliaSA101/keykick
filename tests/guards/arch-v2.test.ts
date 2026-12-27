/**
 * Архитектурный замок v2 (Орг-момент 3, Ц4.0b/0c):
 * глубина папок src/ ≤ 4, храповик ширины подсистем ≤ 12, 0 eslint-disable в src/,
 * 0 runtime-циклов импортов в src/, храповик межэкранных импортов screens/A → screens/B,
 * потолок <style> в .vue ≤ 180 строк и храповик сырой ★ в шаблонах.
 */
import { readFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { describe, expect, it } from 'vitest';
import { codeFiles, rel, root, withoutComments } from './lib';

/** Извлекает статические runtime-импорты файла (игнорируя import type и { type X }). */
export function runtimeImportsOf(file: string, source: string, known: ReadonlySet<string>): string[] {
  let s = source;
  if (file.endsWith('.vue')) {
    s = [...s.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1] ?? '').join('\n');
  }
  s = withoutComments(s);
  const out: string[] = [];
  const re = /\b(?:import|export)\s+(?!type\b)(?:([\s\S]*?)\s+from\s+)?['"](\.[^'"]+)['"]/g;
  for (const m of s.matchAll(re)) {
    const clause = (m[1] ?? '').trim();
    if (clause.startsWith('{') && clause.endsWith('}')) {
      const inner = clause.slice(1, -1).split(',').map((x) => x.trim()).filter(Boolean);
      if (inner.length > 0 && inner.every((x) => /^type\s+/.test(x))) continue;
    }
    const base = posix.normalize(posix.join(posix.dirname(file), m[2] ?? ''));
    const hit = [base, `${base}.ts`, `${base}.vue`, `${base}/index.ts`].find((c) => known.has(c));
    if (hit) out.push(hit);
  }
  return out;
}

/** Ищет runtime-циклы в ориентированном графе зависимостей. */
export function findCycles(adj: ReadonlyMap<string, readonly string[]>): string[][] {
  const visited = new Set<string>();
  const onStack = new Set<string>();
  const stack: string[] = [];
  const cycles: string[][] = [];
  const dfs = (u: string): void => {
    visited.add(u);
    onStack.add(u);
    stack.push(u);
    for (const v of adj.get(u) ?? []) {
      if (!visited.has(v)) dfs(v);
      else if (onStack.has(v)) cycles.push([...stack.slice(stack.indexOf(v)), v]);
    }
    stack.pop();
    onStack.delete(u);
  };
  for (const u of adj.keys()) if (!visited.has(u)) dfs(u);
  return cycles;
}

/** Суммарное число строк внутри тегов <style> файла .vue. */
export function styleLineCount(source: string): number {
  return [...source.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].reduce((acc, m) => acc + (m[1] ?? '').split('\n').length, 0);
}

const srcFiles = codeFiles('src').map(rel);
const srcSet = new Set(srcFiles);

describe('глубина папок src/ ≤ 4 (Ц4.0b)', () => {
  it('страж видит файлы и ловит вложенность > 4', () => {
    expect(srcFiles.length).toBeGreaterThan(20);
    expect('src/components/learn/games/Tab.vue'.split('/').length - 1).toBe(4);
    expect('src/a/b/c/d/x.ts'.split('/').length - 1).toBeGreaterThan(4);
  });

  it('все файлы кода в src/ не глубже 4 уровней', () => {
    const deep = srcFiles.filter((f) => f.split('/').length - 1 > 4);
    expect(deep).toEqual([]);
  });
});

describe('храповик ширины подсистем ≤ 12 файлов (Ц4.0b)', () => {
  const WIDE_BASELINE: Readonly<Record<string, number>> = {
    'src/app/save': 13,
  };

  it('страж видит подсистемы и не пропускает рост сверх 12', () => {
    expect(srcFiles.some((f) => f.startsWith('src/components/shell/'))).toBe(true);
    const counts = new Map<string, number>();
    for (const f of srcFiles) {
      const p = f.split('/');
      if (['engine', 'app', 'components', 'screens'].includes(p[1] ?? '') && p.length >= 4) {
        const key = p.slice(0, 3).join('/');
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }
    const over = [...counts.entries()]
      .filter(([dir, n]) => n > (WIDE_BASELINE[dir] ?? 12))
      .map(([dir, n]) => `${dir}: ${n} > ${WIDE_BASELINE[dir] ?? 12}`);
    expect(over).toEqual([]);
  });
});

describe('0 директив eslint-disable в src/ (Ц4.0b)', () => {
  const DISABLE_RE = /eslint-disable/;

  it('страж узнаёт eslint-disable и проверяет весь src/', () => {
    expect(DISABLE_RE.test('// eslint-disable-next-line no-console')).toBe(true);
    const bad = srcFiles.filter((f) => DISABLE_RE.test(readFileSync(join(root, f), 'utf8')));
    expect(bad).toEqual([]);
  });
});

describe('0 runtime-циклов импортов в src/ (Ц4.0b)', () => {
  it('страж ловит искусственный цикл и игнорирует import type', () => {
    const fake = new Set(['src/a.ts', 'src/b.ts']);
    const cyc = findCycles(new Map([
      ['src/a.ts', runtimeImportsOf('src/a.ts', "import { b } from './b';", fake)],
      ['src/b.ts', runtimeImportsOf('src/b.ts', "import { a } from './a';", fake)],
    ]));
    expect(cyc).toHaveLength(1);
    const typeOnly = findCycles(new Map([
      ['src/a.ts', runtimeImportsOf('src/a.ts', "import type { B } from './b';", fake)],
      ['src/b.ts', runtimeImportsOf('src/b.ts', "import { a } from './a';", fake)],
    ]));
    expect(typeOnly).toEqual([]);
  });

  it('в src/ нет runtime-циклов импортов', () => {
    const adj = new Map<string, string[]>();
    for (const f of srcFiles) adj.set(f, runtimeImportsOf(f, readFileSync(join(root, f), 'utf8'), srcSet));
    expect(findCycles(adj)).toEqual([]);
  });
});

describe('храповик межэкранных импортов screens/A → screens/B (Ц4.0b)', () => {
  const BASELINE = new Set<string>([
    'src/screens/dev/learnStand.ts -> src/screens/frame/frameSession.ts',
    'src/screens/dev/StandComic.vue -> src/screens/frame/frameSession.ts',
    'src/screens/dev/StandNews.vue -> src/screens/frame/frameSession.ts',
    'src/screens/frame/frameSession.ts -> src/screens/path/stand.ts',
    'src/screens/frame/FrameStand.vue -> src/screens/head/HeadWindows.vue',
    'src/screens/frame/FrameStand.vue -> src/screens/dev/StandComic.vue',
    'src/screens/frame/FrameStand.vue -> src/screens/dev/StandNews.vue',
    'src/screens/frame/FrameStand.vue -> src/screens/system/UpdateWindow.vue',
    'src/screens/frame/FrameStand.vue -> src/screens/parent/stand.ts',
    'src/screens/frame/FrameStand.vue -> src/screens/path/stand.ts',
    'src/screens/frame/FrameStand.vue -> src/screens/dev/learnStand.ts',
    'src/screens/free/Free.vue -> src/screens/fun/FunEndTail.vue',
    'src/screens/free/Free.vue -> src/screens/fun/FunHead.vue',
    'src/screens/free/Free.vue -> src/screens/fun/FunStart.vue',
    'src/screens/free/Free.vue -> src/screens/fun/useFunRun.ts',
    'src/screens/free/FreeScene.vue -> src/screens/fun/KitSprite.vue',
    'src/screens/free/FreeScene.vue -> src/screens/fun/RecordSign.vue',
    'src/screens/fun/FunShell.vue -> src/screens/free/Free.vue',
    'src/screens/fun/FunShell.vue -> src/screens/keeper/Keeper.vue',
    'src/screens/fun/FunShell.vue -> src/screens/keepy/Keepy.vue',
    'src/screens/fun/FunShell.vue -> src/screens/memo/Memo.vue',
    'src/screens/fun/FunShell.vue -> src/screens/mini/Mini.vue',
    'src/screens/head/HeadWindows.vue -> src/screens/club/ClubWindow.vue',
    'src/screens/keeper/Keeper.vue -> src/screens/fun/FunEndTail.vue',
    'src/screens/keeper/Keeper.vue -> src/screens/fun/FunHead.vue',
    'src/screens/keeper/Keeper.vue -> src/screens/fun/FunStart.vue',
    'src/screens/keeper/Keeper.vue -> src/screens/fun/useFunRun.ts',
    'src/screens/keeper/KeeperScene.vue -> src/screens/fun/KitSprite.vue',
    'src/screens/keeper/KeeperScene.vue -> src/screens/fun/RecordSign.vue',
    'src/screens/keepy/Keepy.vue -> src/screens/fun/FunEndButtons.vue',
    'src/screens/keepy/Keepy.vue -> src/screens/fun/FunHead.vue',
    'src/screens/keepy/Keepy.vue -> src/screens/fun/FunStart.vue',
    'src/screens/keepy/Keepy.vue -> src/screens/fun/useFunRun.ts',
    'src/screens/keepy/KeepyScene.vue -> src/screens/fun/RecordSign.vue',
    'src/screens/match/MatchScene.vue -> src/screens/fun/KitSprite.vue',
    'src/screens/match/MatchScene.vue -> src/screens/keeper/keeperGeo.ts',
    'src/screens/memo/Memo.vue -> src/screens/fun/FunEndButtons.vue',
    'src/screens/memo/Memo.vue -> src/screens/fun/FunHead.vue',
    'src/screens/memo/Memo.vue -> src/screens/fun/FunStart.vue',
    'src/screens/memo/Memo.vue -> src/screens/fun/useFunRun.ts',
    'src/screens/memo/Memo.vue -> src/screens/fun/RecordSign.vue',
    'src/screens/mini/Mini.vue -> src/screens/fun/FunEndButtons.vue',
    'src/screens/mini/Mini.vue -> src/screens/fun/FunHead.vue',
    'src/screens/mini/Mini.vue -> src/screens/fun/FunStart.vue',
    'src/screens/mini/Mini.vue -> src/screens/fun/useFunRun.ts',
    'src/screens/mini/Mini.vue -> src/screens/fun/RecordSign.vue',
    'src/screens/parent/ParentScreen.vue -> src/screens/probe/lazy.ts',
    'src/screens/probe/asFrame.ts -> src/screens/frame/frameCode.ts',
    'src/screens/probe/asFrame.ts -> src/screens/frame/frameSession.ts',
    'src/screens/probe/ProbeBlock.vue -> src/screens/frame/frameFixture.ts',
    'src/screens/result/ResultScreen.vue -> src/screens/match/MatchScene.vue',
    'src/screens/result/ResultScreen.vue -> src/screens/match/view.ts',
  ]);

  it('нет новых горизонтальных импортов между разными экранами', () => {
    const added: string[] = [];
    for (const f of srcFiles) {
      if (!f.startsWith('src/screens/')) continue;
      const subA = f.split('/')[2];
      const s = withoutComments(readFileSync(join(root, f), 'utf8'));
      for (const m of s.matchAll(/(?:from\s+|import\(\s*|import\s+)['"](\.[^'"]+)['"]/g)) {
        const base = posix.normalize(posix.join(posix.dirname(f), m[1] ?? ''));
        const to = [base, `${base}.ts`, `${base}.vue`, `${base}/index.ts`].find((c) => srcSet.has(c));
        if (to && to.startsWith('src/screens/') && to.split('/')[2] !== subA) {
          const edge = `${f} -> ${to}`;
          if (!BASELINE.has(edge)) added.push(edge);
        }
      }
    }
    expect(added).toEqual([]);
  });
});

describe('потолок <style> ≤ 180 строк и храповик сырой ★ (Ц4.0b/0c)', () => {
  const STYLE_BASELINE: Readonly<Record<string, number>> = {
    'src/screens/museum/MuseumScreen.vue': 189,
  };
  const RAW_STAR_BASELINE = new Set<string>([]);
  const UNSCOPED_STYLE_BASELINE = new Set<string>([
    'src/components/home/SceneFill.vue',
    'src/screens/dev/KitSheet.vue',
  ]);

  function hasUnscopedStyle(source: string): boolean {
    for (const m of source.matchAll(/<style\b([^>]*)>/g)) {
      if (!/\bscoped\b/.test(m[1] ?? '')) return true;
    }
    return false;
  }

  it('блок <style> в .vue не превышает 180 строк (с храповиком легаси)', () => {
    expect(styleLineCount('<style scoped>\n.a{}\n.b{}\n</style>')).toBe(4);
    const over = srcFiles
      .filter((f) => f.endsWith('.vue'))
      .map((f) => ({ f, lines: styleLineCount(readFileSync(join(root, f), 'utf8')) }))
      .filter(({ f, lines }) => lines > (STYLE_BASELINE[f] ?? 180))
      .map(({ f, lines }) => `${f}: ${lines} > ${STYLE_BASELINE[f] ?? 180}`);
    expect(over).toEqual([]);
  });

  it('в src/components/ и src/screens/ все блоки <style> имеют атрибут scoped (кроме храповика)', () => {
    expect(hasUnscopedStyle('<style scoped>.a{}</style>')).toBe(false);
    expect(hasUnscopedStyle('<style>.a{}</style>')).toBe(true);
    const found = srcFiles
      .filter((f) => f.endsWith('.vue') && (f.startsWith('src/components/') || f.startsWith('src/screens/')))
      .filter((f) => hasUnscopedStyle(readFileSync(join(root, f), 'utf8')));
    const added = found.filter((f) => !UNSCOPED_STYLE_BASELINE.has(f));
    const stale = [...UNSCOPED_STYLE_BASELINE].filter((f) => !found.includes(f));
    expect(added).toEqual([]);
    expect(stale).toEqual([]);
  });

  it('новые .vue-файлы не используют сырую ★ в <template> мимо StarIcon.vue', () => {
    const added = srcFiles
      .filter((f) => f.endsWith('.vue') && f !== 'src/components/kit/StarIcon.vue')
      .filter((f) => {
        const m = readFileSync(join(root, f), 'utf8').match(/<template\b[^>]*>([\s\S]*?)<\/template>/);
        return m !== null && /★/.test(m[1] ?? '') && !RAW_STAR_BASELINE.has(f);
      });
    expect(added).toEqual([]);
  });
});
