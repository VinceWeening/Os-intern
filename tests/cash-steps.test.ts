import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  CASH_STEPS,
  LAST_INPUT_STEP,
  REVIEW_STEP,
  errorsForStep,
  firstStepWithIssue,
  readLayout,
  readStep,
  stepOfField,
  stepState,
  stepsWithIssues,
} from "@/lib/cash/steps";
import { CashStepper } from "@/components/cash/cash-steps";

const turnover = ["turnover_cents", "sold_vouchers_cents"];

describe("kassa-afslag in stappen", () => {
  it("volgt de bestaande blokken van het formulier", () => {
    expect(CASH_STEPS.map((s) => s.label)).toEqual([
      "Gegevens",
      "Tellen",
      "Omzet",
      "Betaalwijzen",
      "Indienen",
    ]);
    expect(LAST_INPUT_STEP).toBe(3);
    expect(REVIEW_STEP).toBe(4);
  });

  it("zet elk veld in de stap waar het wordt ingevuld", () => {
    for (const field of ["employee", "location", "date"])
      expect(stepOfField(field, turnover)).toBe(0);
    for (const field of ["count-5000", "count-5", "opening", "openingReason", "cash"])
      expect(stepOfField(field, turnover)).toBe(1);
    for (const field of ["turnover_cents", "sold_vouchers_cents", "required"])
      expect(stepOfField(field, turnover)).toBe(2);
    for (const field of ["pax_cents", "ideal_cents", "result", "register", "explanation", "notes"])
      expect(stepOfField(field, turnover)).toBe(3);
  });

  it("volgt aangepaste omzetvelden uit de formulierinstellingen", () => {
    expect(stepOfField("drank", ["keuken", "drank"])).toBe(2);
    expect(stepOfField("turnover_cents", ["keuken"])).toBe(3);
  });

  it("vindt de eerste stap met een fout", () => {
    expect(firstStepWithIssue({ pax_cents: "x", "count-500": "y" }, turnover)).toBe(1);
    expect(firstStepWithIssue({}, turnover)).toBeNull();
    expect([...stepsWithIssues({ date: "a", notes: "b" }, turnover)].sort()).toEqual([0, 3]);
  });

  it("laat bij Volgende alleen de fouten van de huidige stap zien", () => {
    expect(
      errorsForStep({ date: "a", turnover_cents: "b", pax_cents: "c" }, 2, turnover),
    ).toEqual({ turnover_cents: "b" });
  });

  it("toont per stap of hij klaar is, open staat of nog moet komen", () => {
    const issues = new Set([1]);
    expect(stepState(2, 2, 3, issues)).toBe("current");
    expect(stepState(0, 2, 3, issues)).toBe("done");
    expect(stepState(1, 2, 3, issues)).toBe("issue");
    expect(stepState(3, 2, 3, issues)).toBe("todo");
  });

  it("toont Indienen nooit als klaar zolang er niet is ingediend", () => {
    expect(stepState(REVIEW_STEP, 1, REVIEW_STEP + 1, new Set())).toBe("todo");
    expect(stepState(REVIEW_STEP, REVIEW_STEP, REVIEW_STEP + 1, new Set())).toBe("current");
  });

  it("kiest standaard de stappen, tenzij één scherm is bewaard", () => {
    expect(readLayout(null)).toBe("steps");
    expect(readLayout("onzin")).toBe("steps");
    expect(readLayout("single")).toBe("single");
  });

  it("herstelt alleen geldige invoerstappen", () => {
    expect(readStep("2")).toBe(2);
    expect(readStep(null)).toBe(0);
    expect(readStep("4")).toBe(0);
    expect(readStep("1.5")).toBe(0);
  });

  it("markeert de huidige stap voor schermlezers", () => {
    const html = renderToStaticMarkup(
      createElement(CashStepper, {
        current: 1,
        visited: 2,
        issues: new Set<number>(),
        onPick: () => {},
      }),
    );
    expect(html.match(/<li /g)).toHaveLength(5);
    expect(html.match(/aria-current="step"/g)).toHaveLength(1);
    expect(html).toContain('class="cash-step is-done"');
    expect(html).toContain('class="cash-step is-todo"');
  });
});
