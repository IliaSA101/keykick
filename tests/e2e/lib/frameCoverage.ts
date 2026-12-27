export type FrameType = 'scoped' | 'qa' | 'contract' | 'late-spec' | 'whole-image';

export interface CompositionContract {
  code: string;
  type: FrameType;
  area: string;
  requiredTexts?: string[];
  requiredImages?: string[];
  requiredActions?: string[];
  forbidden?: string[];
}

export interface CompositionObservation {
  text: string;
  images: string[];
  actions: string[];
}

/** Нормализуем только повторные пробелы: регистр, знаки и подписи клавиш остаются значимыми. */
const text = (value: string): string => value.replace(/\s+/gu, ' ').trim();

const counts = (values: string[]): Map<string, number> => {
  const result = new Map<string, number>();
  for (const value of values) result.set(value, (result.get(value) ?? 0) + 1);
  return result;
};

/** Обязательные изображения не запрещают прочие; действия, наоборот, сравниваются целиком. */
function multisetIssues(
  contract: CompositionContract,
  kind: 'изображение' | 'действие',
  expected: string[],
  actual: string[],
): string[] {
  const wanted = counts(expected);
  const allowed = new Set(expected);
  const received = counts(kind === 'изображение' ? actual.filter((value) => allowed.has(value)) : actual);
  const issues: string[] = [];
  for (const [value, count] of wanted) {
    const difference = (received.get(value) ?? 0) - count;
    if (difference < 0) issues.push(`${contract.code} · ${contract.type} · нет ${kind} «${value}» ×${-difference}`);
    if (difference > 0) issues.push(`${contract.code} · ${contract.type} · лишнее ${kind} «${value}» ×${difference}`);
  }
  if (kind === 'действие') {
    for (const [value, count] of received) {
      if (!wanted.has(value)) issues.push(`${contract.code} · ${contract.type} · лишнее ${kind} «${value}» ×${count}`);
    }
  }
  return issues;
}

/** Возвращает читаемые потери и лишние узлы; пустой список — scoped-состав совпал. */
export function checkComposition(contract: CompositionContract, actual: CompositionObservation): string[] {
  const actualText = text(actual.text);
  const issues: string[] = [];
  for (const required of contract.requiredTexts ?? []) {
    if (!actualText.includes(text(required))) issues.push(`${contract.code} · ${contract.type} · нет текст «${text(required)}»`);
  }
  issues.push(...multisetIssues(contract, 'изображение', contract.requiredImages ?? [], actual.images));
  issues.push(...multisetIssues(contract, 'действие', contract.requiredActions?.map(text) ?? [], actual.actions.map(text)));
  for (const forbidden of contract.forbidden ?? []) {
    if (actualText.includes(text(forbidden))) issues.push(`${contract.code} · ${contract.type} · лишнее запрещённый текст «${text(forbidden)}»`);
  }
  return issues;
}
