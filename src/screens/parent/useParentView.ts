/**
 * Состояние и вычисляемые представления страницы родителя (вынесено из ParentScreen.vue, Ц4.0c, 074-Р7).
 */
import { computed, inject, nextTick, onMounted, ref, watch, type Ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { yardLessons, type YardLessonMeta } from '../../app/packs/usePack';
import { saveOnePlayerFile } from '../../app/save/exportFile';
import { channelOf, useSession } from '../../app/save/session';
import type { AttackSteps, CopyGroup, TimeView, VolumeSteps } from '../../components/parent/types';
import { oldVersionUrl } from '../../components/shell/footer';
import news from '../../content/news.json';
import type { BreakSettings } from '../../engine/break/model';
import { shortVersion } from '../../engine/club/start';
import { hardKeys } from '../../engine/coach/keys';
import type { Day } from '../../engine/day/section';
import { emptyMatch, matchDef, type MatchSettings, type StrictPreset, type VolumePreset } from '../../engine/match/section';
import { PARENT_TABS, resolveActivePid, resolveParentMode, skillDashboard, type ParentPlayerTab, type ParentScope } from '../../engine/parent/dashboard';
import { MAX_PLAYERS } from '../../engine/players/entry';
import { lastFile, playerSubtitle, progressFacts } from '../../engine/parent/progress';
import { deviceRow, stuckRows, type DeviceState, type StuckPlayer } from '../../engine/parent/repair';
import { timeSummary } from '../../engine/parent/time';
import { barSegments, canStep, canStepAttackRows, canStepVolumePct, courseOf, isSubMinute, isTotalSubMinute, lessonChoices, methodStep, minutesOf, presetStep, stepAttackRows, stepRule, stepVolumePct, totalMinutes, volumePresetStep } from '../../engine/parent/view';
import { canDelete } from '../../engine/save/bin';
import { APP_VERSION, type Envelope } from '../../engine/save/envelope';
import { remind } from '../../engine/save/remind';
import { isObj } from '../../engine/save/snapshot';
import { parentNews } from '../../engine/versions/news';
import { plural } from '../../i18n/plural';
import { ru } from '../../i18n/ru';
import { useParentOps } from './actions';
import { resolveStandMode, useOnParentStand, useParentStand } from './stand';

export function useParentView(deps: {
  players: Ref<Envelope[]>;
  cur: Ref<string>;
  order: Ref<string[]>;
  names: Ref<Record<string, string>>;
  lessonRules: Ref<Record<string, YardLessonMeta>>;
  exported: Ref<unknown>;
  today: () => string;
}) {
  const p = ru.parent;
  const player = computed(() => deps.players.value.find((e) => e.pid === deps.cur.value));
  const facts = computed(() => (player.value ? progressFacts(player.value, deps.order.value) : null));
  const dash = computed(() => (player.value ? skillDashboard(player.value, deps.order.value, deps.names.value, deps.today()) : null));
  const tiles = computed(() => {
    const f = facts.value;
    if (!f) return [];
    const list: [string, number | null][] = [[ru.start.lost.coins, f.coins], [p.facts.stars, f.stars], [p.facts.matches, f.matches], [p.facts.days, f.days], [p.facts.passed, f.passed]];
    return list.filter((t): t is [string, number] => t[1] !== null);
  });
  const remindDays = computed(() => {
    const l = lastFile(deps.exported.value, deps.today());
    return l.kind === 'ago' ? l.days : null;
  });
  const clubName = computed(() => {
    const club = player.value?.sections.club?.data;
    return isObj(club) && typeof club.name === 'string' ? club.name : '';
  });
  const lessonName = computed(() => {
    const cur = player.value?.sections[`course:${player.value.course}`]?.data;
    return isObj(cur) && typeof cur.current === 'string' ? (deps.names.value[cur.current] ?? '') : '';
  });
  const section = (name: string): unknown => (player.value !== undefined && Object.hasOwn(player.value.sections, name) ? player.value.sections[name]?.data : undefined);
  const courseKey = computed(() => `course:${player.value?.course ?? ''}`);
  const course = computed(() => courseOf(section(courseKey.value)));
  const choices = computed(() => lessonChoices(course.value, deps.order.value, deps.names.value));
  const rule = computed<MatchSettings>(() => {
    const d = section(matchDef.name);
    return matchDef.check(d).length === 0 ? (d as MatchSettings) : emptyMatch();
  });
  const methodLesson = computed(() => {
    const id = course.value?.current;
    const r = id === undefined ? undefined : deps.lessonRules.value[id];
    return id === undefined || r === undefined ? null : { no: deps.order.value.indexOf(id) + 1, ...r };
  });
  const methodOn = computed(() => methodStep(rule.value, methodLesson.value ?? undefined) !== null);
  const dayData = computed(() => (section('day') ?? {}) as Day);
  const summary = computed(() => timeSummary(dayData.value, deps.today()));
  const timeView = computed<TimeView>(() => {
    const s = summary.value;
    const segs = barSegments(s.days);
    return {
      rows: s.today.map((ms, i) => ({
        todayMin: minutesOf(ms),
        weekMin: minutesOf(s.week[i] ?? 0),
        todayLess: isSubMinute(ms),
        weekLess: isSubMinute(s.week[i] ?? 0),
      })),
      totalTodayMin: totalMinutes(s.today),
      totalWeekMin: totalMinutes(s.week),
      totalTodayLess: isTotalSubMinute(s.today),
      totalWeekLess: isTotalSubMinute(s.week),
      days: s.days.map((d, i) => ({ day: d.day, minutes: minutesOf(d.totalMs), less: isSubMinute(d.totalMs), px: segs[i]?.px ?? [] })),
      marks: s.marks,
    };
  });
  const attackSteps = computed<AttackSteps>(() => ({
    goalMax: { minus: canStep(rule.value, 'goalMax', -1), plus: canStep(rule.value, 'goalMax', 1) },
    concedeMin: { minus: canStep(rule.value, 'concedeMin', -1), plus: canStep(rule.value, 'concedeMin', 1) },
  }));
  const volumeSteps = computed<VolumeSteps>(() => ({
    maxAttackRows: {
      minus: canStepAttackRows(rule.value, -1, methodLesson.value ?? undefined),
      plus: canStepAttackRows(rule.value, 1, methodLesson.value ?? undefined),
    },
    volumePct: {
      minus: canStepVolumePct(rule.value, -1),
      plus: canStepVolumePct(rule.value, 1),
    },
  }));
  const hard = computed(() => {
    const c = section('coach') as { keys?: Record<string, string> } | undefined;
    return c?.keys === undefined ? [] : hardKeys({ keys: c.keys }, 3).map((k) => ({ ch: k.ch, misses: k.misses }));
  });
  const last = computed(() => {
    const l = lastFile(deps.exported.value, deps.today());
    if (l.kind === 'never') return p.file.never;
    return l.kind === 'today' ? ru.map.today : `${l.days} ${plural(l.days, p.file.ago)}`;
  });
  const grade = computed<number | null>(() => {
    const s = section('school');
    return isObj(s) && typeof s.grade === 'number' && Number.isInteger(s.grade) && s.grade >= 1 && s.grade <= 8 ? s.grade : null;
  });

  return { player, facts, dash, tiles, remindDays, clubName, lessonName, courseKey, course, choices, rule, methodLesson, methodOn, dayData, timeView, attackSteps, volumeSteps, hard, last, grade };
}

/** Контроллер состояния `ParentScreen.vue`: масштаб (`player | shared | probe`), 4 личные под-вкладки, перечитывание диска и действия. */
export function useParentScreen(actions: { pickFile: () => void; focusAdd: () => void }, hasProbe: boolean) {
  const session = useSession();
  const transfer = session.transfer;
  const route = useRoute();
  const router = useRouter();
  const p = ru.parent;
  const clock = inject<(() => { now: number; day: string }) | null>('kk-home-clock', null);
  const today = (): string => clock?.().day ?? new Date().toLocaleDateString('sv-SE');

  const players = ref<Envelope[]>([]);
  const order = ref<string[]>([]);
  const names = ref<Record<string, string>>({});
  const lessonRules = ref<Record<string, YardLessonMeta>>({});
  const restSettings = ref<BreakSettings>(session.break.settings);
  const rawCopies = ref<CopyGroup[]>([]);
  const binCount = ref(0);
  const needRemind = ref(false);
  const deletable = ref(false);
  const exported = ref<unknown>(null);
  const cur = ref('');
  const stuck = ref<StuckPlayer[]>([]);
  const state = ref<DeviceState>('ok');
  const deviceNote = ref('');
  const saveOneNote = ref<'' | 'saved' | 'fail'>('');
  const ready = ref(false);
  const rev = ref(0);
  const stand = useParentStand();
  const standing = useOnParentStand();
  let standTab = stand().tab;
  let initialized = false;

  const initMode = standing
    ? resolveStandMode(stand())
    : resolveParentMode({ scope: route.query.scope, tab: route.query.tab, playersCount: 1, allowProbe: hasProbe });
  const scope = ref<ParentScope>(initMode.scope);
  const activeTab = ref<ParentPlayerTab>(initMode.tab);
  const showProbe = computed(() => hasProbe && ((ready.value && !standing) || scope.value === 'probe'));
  const subtabs: readonly ParentPlayerTab[] = PARENT_TABS;
  const scopeItems = computed<{ id: ParentScope; label: string; disabled: boolean; badge: number; probe: boolean }[]>(() => [
    { id: 'player', label: p.scopes.player, disabled: players.value.length === 0, badge: 0, probe: false },
    { id: 'shared', label: p.scopes.shared, disabled: false, badge: binCount.value, probe: false },
    ...(showProbe.value ? [{ id: 'probe' as const, label: p.scopes.probe, disabled: false, badge: 0, probe: true }] : []),
  ]);

  watch(() => stand().fileText, (ft) => {
    if (standing && ft) scope.value = 'shared';
  });
  watch(() => [route.query.scope, route.query.tab], ([qs, qt]) => {
    if (standing || !initialized) return;
    if (qs !== undefined || qt !== undefined) {
      const m = resolveParentMode({ scope: qs, tab: qt, playersCount: players.value.length, allowProbe: showProbe.value });
      scope.value = m.scope;
      activeTab.value = m.tab;
    }
  });

  function syncQuery(nextScope: ParentScope, nextTab: ParentPlayerTab): void {
    if (standing) return;
    const query: Record<string, string> = {};
    for (const [k, v] of Object.entries(route.query)) {
      if (typeof v === 'string' && k !== 'scope' && k !== 'tab') query[k] = v;
    }
    if (nextScope === 'probe') query.tab = 'probe';
    else if (nextScope === 'shared') query.scope = 'shared';
    else query.tab = nextTab;
    void router.replace({ query });
  }

  function selectScope(next: ParentScope): void {
    if (next === 'player' && players.value.length === 0) return;
    scope.value = next;
    syncQuery(next, activeTab.value);
  }
  function selectTab(tab: ParentPlayerTab): void {
    scope.value = 'player';
    activeTab.value = tab;
    syncQuery('player', tab);
  }
  async function openFilePicker(): Promise<void> {
    if (scope.value !== 'shared') {
      selectScope('shared');
      await nextTick();
    }
    actions.pickFile();
  }
  async function openAddPlayer(): Promise<void> {
    if (scope.value !== 'shared') {
      selectScope('shared');
      await nextTick();
    }
    actions.focusAdd();
  }
  function saveCurrentPlayerFile(): void {
    if (!view.player.value) return;
    const ok = saveOnePlayerFile(session, view.player.value.pid, new Date(), globalThis.location.origin + globalThis.location.pathname);
    saveOneNote.value = ok ? 'saved' : 'fail';
  }

  function playerSub(env: Envelope): string {
    const s = playerSubtitle(env, order.value);
    if (s.club === '') return p.newClubSub;
    return s.lessonNo === null ? `«${s.club}»` : `«${s.club}» · ${p.lessonShort} ${s.lessonNo}`;
  }
  const copyGroups = computed<CopyGroup[]>(() =>
    rawCopies.value.map((g) => {
      const env = players.value.find((e) => e.pid === g.pid);
      return env === undefined ? g : { ...g, sub: playerSub(env) };
    }),
  );
  const currentCopyGroup = computed<CopyGroup | undefined>(() => copyGroups.value.find((g) => g.pid === cur.value));
  const totalCopies = computed(() => rawCopies.value.reduce((acc, g) => acc + g.copies.length, 0));

  function refresh(): void {
    rev.value += 1;
    const here = transfer.here();
    players.value = here.players;
    stuck.value = here.stuck;
    state.value = here.state;
    exported.value = here.device?.parent.exported ?? null;
    deletable.value = here.device !== null && canDelete(here.device);
    restSettings.value = session.break.settings;
    binCount.value = session.bin.list(today()).length;
    rawCopies.value = here.players.map((e) => {
      const got = transfer.copies(e.pid);
      return { pid: e.pid, name: e.name, copies: got.ok ? got.value : [] };
    });
    needRemind.value = here.device !== null && remind(here.device, here.players, today());
    cur.value = resolveActivePid(players.value, cur.value, session.tabPid.value);
    if (standTab !== undefined && players.value.some((e) => e.pid === standTab)) {
      cur.value = standTab;
      standTab = undefined;
    }
    if (!initialized) {
      initialized = true;
      const m = standing
        ? resolveStandMode(stand(), { hasBinned: binCount.value > 0, playersCount: here.players.length })
        : resolveParentMode({ scope: route.query.scope, tab: route.query.tab, playersCount: here.players.length, allowProbe: hasProbe && !standing });
      scope.value = m.scope;
      activeTab.value = m.tab;
    } else if (here.players.length === 0 && scope.value === 'player') {
      scope.value = 'shared';
    }
  }

  const holds = (pid: string): boolean => session.player.value.kind !== 'none' && session.player.value.pid === pid;
  const troubleRows = computed(() => stuckRows(stuck.value));
  const deviceRows = computed(() => { const row = deviceRow(state.value); return row ? [row] : []; });
  const headerStuckRows = computed(() => [...deviceRows.value, ...troubleRows.value]);
  const canAddMore = computed(() => players.value.length + stuck.value.length < MAX_PLAYERS);
  const view = useParentView({ players, cur, order, names, lessonRules, exported, today });
  const ops = useParentOps(session, () => refresh());
  watch(cur, () => {
    saveOneNote.value = '';
    ops.clearPlayerNotes();
  });
  const setRule = (next: MatchSettings | null): void => { if (view.player.value && next !== null) void ops.rule(view.player.value.pid, next); };
  const setPreset = (preset: StrictPreset): void => setRule(presetStep(view.rule.value, preset, view.methodLesson.value ?? undefined));
  const stepAttack = (f: 'goalMax' | 'concedeMin', d: 1 | -1): void => setRule(stepRule(view.rule.value, f, d));
  const methodAttack = (): void => setRule(methodStep(view.rule.value, view.methodLesson.value ?? undefined));
  const setVolumePreset = (preset: VolumePreset): void => setRule(volumePresetStep(view.rule.value, preset, view.methodLesson.value ?? undefined));
  const stepVolumeRows = (d: 1 | -1): void => setRule(stepAttackRows(view.rule.value, d, view.methodLesson.value ?? undefined));
  const stepVolumePctAction = (d: 1 | -1): void => setRule(stepVolumePct(view.rule.value, d, view.methodLesson.value ?? undefined));

  onMounted(async () => {
    await session.init();
    void session.bin.settle(today()).then((changed) => {
      if (changed) refresh();
    });
    refresh();
    ready.value = true;
    const lessons = await yardLessons();
    order.value = lessons.order;
    names.value = lessons.names;
    lessonRules.value = lessons.rules;
  });

  const levelProps = computed(() => ({
    playerPid: view.player.value?.pid ?? '',
    playerName: view.player.value?.name ?? '',
    choices: view.choices.value,
    lessonId: view.course.value?.current ?? '',
    grade: view.grade.value,
    rule: view.rule.value,
    attackSteps: view.attackSteps.value,
    volumeSteps: view.volumeSteps.value,
    methodLesson: view.methodLesson.value,
    methodOn: view.methodOn.value,
    busy: ops.working.value,
    notes: ops.notes,
  }));
  const sharedProps = computed(() => ({
    last: view.last.value,
    order: order.value,
    playersCount: players.value.length + stuck.value.length,
    restSettings: restSettings.value,
    totalCopies: totalCopies.value,
    ready: ready.value,
    rev: rev.value,
    busy: ops.working.value,
    playersNote: ops.notes.add,
    restNote: ops.notes.rest,
    copiesAllNote: ops.notes.copiesAll,
  }));

  return {
    p, players, order, names, needRemind, deletable, cur, stuck, deviceNote, saveOneNote, ready, rev,
    scope, scopeItems, canAddMore, showProbe, subtabs, activeTab, selectScope, selectTab,
    openFilePicker, openAddPlayer, saveCurrentPlayerFile, playerSub, currentCopyGroup,
    refresh, holds, headerStuckRows, ops, setPreset, stepAttack, methodAttack,
    setVolumePreset, stepVolumeRows, stepVolumePct: stepVolumePctAction,
    levelProps, sharedProps,
    version: shortVersion(APP_VERSION) ?? APP_VERSION,
    next: channelOf(import.meta.env.BASE_URL) === 'next',
    history: parentNews(news, APP_VERSION),
    oldUrl: oldVersionUrl(import.meta.env.BASE_URL),
    ...view,
  };
}
