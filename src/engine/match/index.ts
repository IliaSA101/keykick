/** Матч (060-Т9б, 074-Р1): редьюсер `step`, правила, пресеты строгости, итог и переигровка. Часы и случайность — только из событий и семени. */
export { idleMatch, step } from './machine';
export { replay, replayWithEffects } from './replay';
export { attackOutcome, attackRules, classicAttackThresholds, customSettings, DEFAULT_RULES, methodSettings, presetRules, snapshotRules, starRulesOf } from './rules';
export type { RuleLesson } from './rules';
export { ATTACK_ROW_MAX, ATTACK_ROW_MIN, emptyMatch, hasVolumeOverride, matchDef, pickVolumeFields, presetOf, STRICT_PRESETS, VOLUME_PCTS, VOLUME_PRESETS, volumeOf, volumePresetOf } from './section';
export type { MatchSettings, StrictPreset, VolumeConfig, VolumePct, VolumePreset } from './section';
export { isDraw, replayOf, verdictOf } from './verdict';
export type * from './types';
export { penaltyDue, penaltyScored } from './penalty';
export { assistOf, assistRules, backAfter, failsAfter, helpOf, isComeback, restOffered, soften } from './help';
export type { Help } from './help';
export { newStars, permille, SOFT_THREE_STAR_PERMILLE, starCap, starCeiling, starCeilingForVolume, starsOf, TWO_STAR_PERMILLE, volumeStarRows } from './stars';
export type { Assist, StarOpts, Stars } from './stars';
export { recordOf } from './record';
export type { RecordKind, RecordValue, RecordView } from './record';
export { playStats, totalOf } from './verdict';
export { finishMatch, finishMinute, matchPatch, minutePatch, whistle } from './finish';
export type { FinishCtx, MatchSave, Missing, MinuteSave, MinuteView, ResultView, WhistleSave } from './finish';
