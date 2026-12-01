"use client";
import { CASH_STEPS, stepState, type CashLayout } from "@/lib/cash/steps";

// De stappenbalk boven de kassa-afslag. Elke stap is aanklikbaar, zodat je
// altijd terug of vooruit kunt; "Volgende" controleert alleen de huidige stap.
export function CashStepper({
  current,
  visited,
  issues,
  onPick,
  disabled = false,
}: {
  current: number;
  visited: number;
  issues: ReadonlySet<number>;
  onPick: (step: number) => void;
  disabled?: boolean;
}) {
  return (
    <nav className="cash-stepper no-print" aria-label="Stappen kassa-afslag">
      <ol>
        {CASH_STEPS.map((step, index) => {
          const state = stepState(index, current, visited, issues);
          return (
            <li key={step.key} className={`cash-step is-${state}`}>
              <button
                type="button"
                aria-current={state === "current" ? "step" : undefined}
                aria-label={`Stap ${index + 1}: ${step.label}${
                  state === "done"
                    ? ", klaar"
                    : state === "issue"
                      ? ", nog niet compleet"
                      : ""
                }`}
                disabled={disabled}
                onClick={() => onPick(index)}
              >
                <span className="cash-step-dot" aria-hidden="true">
                  {state === "done" ? "✓" : state === "issue" ? "!" : index + 1}
                </span>
                <span className="cash-step-label">{step.label}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

// Schakelaar: stappen of alles op één scherm. Beide blijven als keuze bestaan.
export function CashLayoutSwitch({
  layout,
  onChange,
}: {
  layout: CashLayout;
  onChange: (layout: CashLayout) => void;
}) {
  return (
    <div
      className="count-mode cash-layout-switch"
      role="radiogroup"
      aria-label="Weergave van het formulier"
    >
      {(
        [
          ["steps", "Stappen"],
          ["single", "Eén scherm"],
        ] as const
      ).map(([value, label]) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={layout === value}
          onClick={() => onChange(value)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
