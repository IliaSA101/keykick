/**
 * Разбор связей шаблонов `.vue` для стража `wiring.test.ts` (070 Т1, К1): нажимаемое без обработчика и события
 * компонента, которые место использования не слушает. Шаблон разбирает `vue/compiler-sfc`, скрипт — TypeScript
 * (импорты и `defineEmits`). Файловая система — только в `scanFiles`.
 *
 * Что НЕ ловит: компоненты, подключённые не через `import X from '….vue'` (глобальные, `<component :is>`);
 * обработчик, повешенный на родителя (делегирование); кнопку, которой клик приходит через `v-bind="$attrs"`
 * (такую считаем обработанной); динамический вид `PlaceTag` (`:kind="…"` без `go`) — кнопкой не считаем.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import ts from 'typescript';
import { parse } from 'vue/compiler-sfc';
import { rel } from '../guards/lib';

/** Нарушение: что и где; ключ — без номера строки (файл, тег, событие, номер вхождения). */
export interface Finding {
  key: string;
  file: string;
  line: number;
  tag: string;
  event: string;
  /** Атрибуты места (имена в camelCase): статические — значением, привязанные — `:выражение`. Нужны исключениям. */
  attrs: Record<string, string>;
  /** `silent` — нажимаемое без обработчика; `unheard` — событие компонента, которое место не слушает. */
  kind: 'silent' | 'unheard';
}

/** События «нажатия»: слушатель любого делает элемент живым. */
const PRESS = /^(click|dblclick|auxclick|keydown|keyup|keypress|pointerdown|pointerup|mousedown|mouseup|touchstart|touchend)/;

/** Признаки кнопки у компонента с условным кликом (`@click="go && $emit('click')"`), кроме самого условия: вид места. */
const BUTTON_SIGNS: Record<string, Record<string, string[]>> = { PlaceTag: { kind: ['home'] } };

interface PropNode {
  type: number;
  name: string;
  value?: { content: string };
  arg?: { content: string; isStatic: boolean };
  exp?: { content: string };
}
interface ElNode {
  type: number;
  tag: string;
  props: PropNode[];
  children: ElNode[];
  loc: { start: { line: number } };
}
interface Place {
  el: ElNode;
  inForm: boolean;
  /** Единственный корневой элемент шаблона: ему родитель отдаёт свои обработчики (`@click` на месте использования). */
  root: boolean;
}
export interface Parsed {
  file: string;
  places: Place[];
  emits: string[];
  imports: Map<string, string>;
  /** Условие, при котором компонент отдаёт клик (`go`), или null — отдаёт всегда. */
  clickGate: string | null;
  /** Корень — кнопка без своего обработчика: клик ей даёт родитель, значит нажатие проверяем в месте использования. */
  bareRoot: boolean;
}

const camel = (s: string): string => s.replace(/-(\w)/g, (_, c: string) => c.toUpperCase());
const pascal = (s: string): string => camel(s).replace(/^\w/, (c) => c.toUpperCase());
const isOn = (p: PropNode): boolean => p.type === 7 && p.name === 'on';

/** Имена событий из `defineEmits`: массив, объект и тип (литерал, интерфейс или псевдоним файла). */
export function parseEmits(script: string): string[] {
  const sf = ts.createSourceFile('x.ts', script, ts.ScriptTarget.Latest, true);
  const named = new Map<string, ts.TypeNode | readonly ts.TypeElement[]>();
  sf.forEachChild((n) => {
    if (ts.isTypeAliasDeclaration(n)) named.set(n.name.text, n.type);
    if (ts.isInterfaceDeclaration(n)) named.set(n.name.text, n.members);
  });
  const names: string[] = [];
  const nameOf = (n: ts.PropertyName): string | null => (ts.isIdentifier(n) || ts.isStringLiteral(n) ? n.text : null);
  const fromMembers = (members: readonly ts.TypeElement[]): void => {
    for (const m of members) {
      if (ts.isPropertySignature(m)) {
        const n = nameOf(m.name);
        if (n) names.push(n);
      } else if (ts.isCallSignatureDeclaration(m)) {
        const lit = m.parameters[0]?.type;
        const parts = lit && ts.isUnionTypeNode(lit) ? lit.types : lit ? [lit] : [];
        for (const p of parts) if (ts.isLiteralTypeNode(p) && ts.isStringLiteral(p.literal)) names.push(p.literal.text);
      }
    }
  };
  const fromType = (t: ts.TypeNode): void => {
    if (ts.isTypeReferenceNode(t) && ts.isIdentifier(t.typeName) && named.has(t.typeName.text)) {
      const ref = named.get(t.typeName.text);
      if (ref && 'kind' in ref) fromType(ref);
      else if (ref) fromMembers(ref);
    } else if (ts.isIntersectionTypeNode(t)) t.types.forEach(fromType);
    else if (ts.isTypeLiteralNode(t)) fromMembers(t.members);
    else throw new Error(`defineEmits: вид типа не разобран — ${t.getText(sf)}`);
  };
  const visit = (n: ts.Node): void => {
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'defineEmits') {
      const a = n.arguments[0];
      if (a && ts.isArrayLiteralExpression(a)) for (const e of a.elements) if (ts.isStringLiteralLike(e)) names.push(e.text);
      if (a && ts.isObjectLiteralExpression(a)) for (const p of a.properties) if (p.name) { const k = nameOf(p.name); if (k) names.push(k); }
      const t = n.typeArguments?.[0];
      if (t) fromType(t);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return names.map(camel);
}

/** Локальное имя → путь `.vue` (от корня репозитория) по `import X from './X.vue'`. */
export function parseImports(script: string, fromFile: string): Map<string, string> {
  const sf = ts.createSourceFile('x.ts', script, ts.ScriptTarget.Latest, true);
  const out = new Map<string, string>();
  sf.forEachChild((n) => {
    if (!ts.isImportDeclaration(n) || !ts.isStringLiteral(n.moduleSpecifier)) return;
    const spec = n.moduleSpecifier.text;
    const def = n.importClause?.name;
    if (def && spec.endsWith('.vue') && spec.startsWith('.')) out.set(def.text, join(dirname(fromFile), spec).split('\\').join('/'));
  });
  return out;
}

/** Элементы шаблона по порядку документа; `inForm` — внутри `<form @submit>`. */
function places(nodes: ElNode[], out: Place[], inForm: boolean, root: boolean): void {
  for (const el of nodes) {
    if (el.type !== 1) continue;
    out.push({ el, inForm, root });
    places(el.children, out, inForm || (el.tag === 'form' && el.props.some((p) => isOn(p) && p.arg?.content === 'submit')), false);
  }
}

export function parseVue(source: string, file: string): Parsed {
  const { descriptor } = parse(source, { filename: file });
  const script = `${descriptor.scriptSetup?.content ?? ''}\n${descriptor.script?.content ?? ''}`;
  const ast = descriptor.template?.ast as unknown as { children: ElNode[] } | undefined;
  const list: Place[] = [];
  if (ast) places(ast.children, list, false, ast.children.filter((n) => n.type === 1).length === 1);
  let clickGate: string | null = null;
  for (const { el } of list) {
    for (const p of el.props) {
      const m = isOn(p) && p.arg?.content === 'click' ? /^\s*(\w+)\s*&&\s*\$emit\(\s*['"]click['"]\s*\)\s*$/.exec(p.exp?.content ?? '') : null;
      if (m?.[1]) clickGate = m[1];
    }
  }
  const bareRoot = list.some((x) => x.root && pressable(x.el) && !pressHandled(x.el, x.inForm));
  return { file, places: list, emits: parseEmits(script), imports: parseImports(script, file), clickGate, bareRoot };
}

const hasAttr = (el: ElNode, name: string): boolean => el.props.some((p) => (p.type === 6 && p.name === name) || (p.type === 7 && p.name === 'bind' && p.arg?.content === name));
const attrValue = (el: ElNode, name: string): string | null => el.props.find((p) => p.type === 6 && p.name === name)?.value?.content ?? null;

/** Что слушает место: `@имя`, `v-model` (даёт `update:…`). `null` — слушает всё (`v-on="…"`, `@[динамическое]`). */
function listened(el: ElNode): Set<string> | null {
  const set = new Set<string>();
  for (const p of el.props) {
    if (isOn(p)) {
      if (!p.arg?.isStatic) return null;
      set.add(camel(p.arg.content));
    }
    if (p.type === 7 && p.name === 'model') set.add(`update:${p.arg?.content ? camel(p.arg.content) : 'modelValue'}`);
  }
  return set;
}

function pressHandled(el: ElNode, inForm: boolean): boolean {
  const ls = listened(el);
  if (ls === null || [...ls].some((e) => PRESS.test(e))) return true;
  if (el.props.some((p) => p.type === 7 && p.name === 'bind' && !p.arg)) return true;
  if (hasAttr(el, 'to') || hasAttr(el, 'href')) return true;
  return inForm && el.tag === 'button' && (attrValue(el, 'type') ?? 'submit') === 'submit';
}

function attrsOf(el: ElNode): Record<string, string> {
  const out: Record<string, string> = {};
  for (const p of el.props) {
    if (p.type === 6) out[camel(p.name)] = p.value?.content ?? '';
    else if (p.type === 7 && p.name === 'bind' && p.arg?.content) out[camel(p.arg.content)] = `:${p.exp?.content ?? ''}`;
  }
  return out;
}

/** Компонент-кнопка в этом месте: условия нет — всегда; условие (`go`) — когда оно задано или есть признак вида. */
function isButtonHere(comp: Parsed, name: string, el: ElNode): boolean {
  if (comp.clickGate === null || hasAttr(el, comp.clickGate)) return true;
  return Object.entries(BUTTON_SIGNS[name] ?? {}).some(([attr, vals]) => vals.includes(attrValue(el, attr) ?? '\0'));
}

const pressable = (el: ElNode): boolean => el.tag === 'button' || attrValue(el, 'role') === 'button' || (hasAttr(el, 'tabindex') && attrValue(el, 'tabindex') !== '-1');

/** Нарушения одного файла; `byFile` — разобранные компоненты (их события и условный клик). */
export function findings(p: Parsed, byFile: Map<string, Parsed>): Finding[] {
  const out: Finding[] = [];
  const seen = new Map<string, number>();
  const add = (el: ElNode, tag: string, event: string, kind: Finding['kind']): void => {
    const base = `${p.file}#${tag}@${event}`;
    const i = seen.get(base) ?? 0;
    seen.set(base, i + 1);
    out.push({ key: `${base}#${i}`, file: p.file, line: el.loc.start.line, tag, event, attrs: attrsOf(el), kind });
  };
  for (const { el, inForm, root } of p.places) {
    const name = pascal(el.tag);
    const target = p.imports.get(name);
    const comp = target ? byFile.get(target) : undefined;
    if (comp) {
      const ls = listened(el);
      for (const ev of comp.emits) {
        if (ls === null || ls.has(ev)) continue;
        if (ev !== 'click') add(el, name, ev, 'unheard');
        else if (isButtonHere(comp, name, el)) add(el, name, ev, 'silent');
      }
      if (comp.bareRoot && !comp.emits.includes('click') && !pressHandled(el, false)) add(el, name, 'click', 'silent');
      continue;
    }
    if (!pressable(el) || pressHandled(el, inForm) || (root && p.bareRoot)) continue;
    const role = attrValue(el, 'role') === 'button';
    add(el, el.tag === 'button' ? 'button' : `${el.tag}[${role ? 'role=button' : 'tabindex'}]`, 'click', 'silent');
  }
  return out;
}

const all = (byFile: Map<string, Parsed>): Finding[] => [...byFile.values()].flatMap((p) => findings(p, byFile)).sort((a, b) => a.key.localeCompare(b.key));

/** Нарушения по `.vue`-файлам (абсолютные пути); ключи и пути — от корня репозитория. */
export function scanFiles(files: string[]): Finding[] {
  return all(new Map(files.filter((f) => f.endsWith('.vue')).map((f) => [rel(f), parseVue(readFileSync(f, 'utf8'), rel(f))])));
}

/** Нарушения по шаблонам из строк (для проверки самого стража): имя файла → текст. */
export function scanSources(files: Record<string, string>): Finding[] {
  return all(new Map(Object.entries(files).map(([f, src]) => [f, parseVue(src, f)])));
}
