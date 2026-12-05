export interface Thing {
  id: string;
  source: string | null;
  readers: string[];
  forbid: string[];
  routes: string[];
  frames: string[];
  decisions: string[];
  change: string;
  note?: string;
}
export interface AllowItem {
  thing: string;
  file: string;
  reason: string;
}
export function validateThings(things: unknown): Thing[];
export function validateAllow(raw: unknown): AllowItem[];
export function fileAllowed(file: string, places: string[]): boolean;
export function mentions(text: string, name: string): boolean;
export function findIssues(things: Thing[], files: { file: string; text: string }[], allow?: AllowItem[]): string[];
export function compareToBase(now: string[], base: string[]): { fresh: string[]; fixed: string[] };
