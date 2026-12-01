// Stappenweergave van de kassa-afslag (6 november 2026). De gebruiker kiest
// zelf tussen stappen en alles op één scherm; beide blijven beschikbaar.
// Elke stap toont een bestaand blok van het formulier. Rekenmodel, validatie
// en opslag blijven precies gelijk; alleen de weergave verschilt.

export const CASH_STEPS = [
  { key: "gegevens", label: "Gegevens" },
  { key: "tellen", label: "Tellen" },
  { key: "omzet", label: "Omzet" },
  { key: "betaalwijzen", label: "Betaalwijzen" },
  { key: "indienen", label: "Indienen" },
] as const;

/** Laatste stap met invoer; daarna volgt de bestaande samenvatting. */
export const LAST_INPUT_STEP = 3;
/** De bestaande samenvatting met "Ja, definitief indienen". */
export const REVIEW_STEP = 4;

export type CashLayout = "steps" | "single";
export const LAYOUT_KEY = "os-werkplek:kassa-weergave";
export const stepKey = (closingId: string) =>
  `os-werkplek:kassa-stap:${closingId}`;

/** Zonder bewaarde keuze tonen we de stappen. */
export function readLayout(value: string | null | undefined): CashLayout {
  return value === "single" ? "single" : "steps";
}

/** Bewaarde stap na bijvoorbeeld "Concept opslaan"; alleen invoerstappen. */
export function readStep(value: string | null | undefined): number {
  const step = Number(value);
  return Number.isInteger(step) && step >= 0 && step <= LAST_INPUT_STEP
    ? step
    : 0;
}

const IDENTITY = new Set(["employee", "location", "date"]);
const COUNTING = new Set(["opening", "openingReason", "cash"]);

/**
 * In welke stap wordt dit veld ingevuld (of hoort deze foutmelding)?
 * Omzetvelden volgen de formulierinstellingen: de plus-termen van
 * "Totaal benodigd". Al het andere (betaalwijzen, uitkomsten, toelichting en
 * opmerkingen) staat bij Betaalwijzen.
 */
export function stepOfField(
  field: string,
  turnoverKeys: readonly string[],
): number {
  if (IDENTITY.has(field)) return 0;
  if (field.startsWith("count-") || COUNTING.has(field)) return 1;
  if (field === "required" || turnoverKeys.includes(field)) return 2;
  return LAST_INPUT_STEP;
}

export function errorsForStep(
  errors: Record<string, string>,
  step: number,
  turnoverKeys: readonly string[],
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(errors).filter(
      ([field]) => stepOfField(field, turnoverKeys) === step,
    ),
  );
}

export function stepsWithIssues(
  errors: Record<string, string>,
  turnoverKeys: readonly string[],
): Set<number> {
  return new Set(
    Object.keys(errors).map((field) => stepOfField(field, turnoverKeys)),
  );
}

export function firstStepWithIssue(
  errors: Record<string, string>,
  turnoverKeys: readonly string[],
): number | null {
  const steps = [...stepsWithIssues(errors, turnoverKeys)];
  return steps.length ? Math.min(...steps) : null;
}

export type StepState = "current" | "done" | "issue" | "todo";

/** "visited" is het aantal stappen dat je al hebt gezien (hoogste index + 1). */
export function stepState(
  index: number,
  current: number,
  visited: number,
  issues: ReadonlySet<number>,
): StepState {
  if (index === current) return "current";
  // Indienen is pas klaar ná het indienen; dan toont het formulier geen stappen meer.
  if (index >= REVIEW_STEP || index >= visited) return "todo";
  return issues.has(index) ? "issue" : "done";
}
