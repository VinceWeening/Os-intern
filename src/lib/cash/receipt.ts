import { euro, type Totals } from "./model";
import { evaluateDefinition, type FormDefinition } from "./form-definition";
import { hiddenForNow } from "./presentation";

// The calculation of one closing as receipt lines, for media that cannot use
// the React overview (the PDF). Mirrors CashOverview in
// components/cash/totals.tsx; keep both in step when the receipt changes.
export type ReceiptLine = {
  key: string;
  sign: "" | "+" | "−";
  label: string;
  value: number | null;
  detail: string | null;
};
export type Receipt = {
  need: { label: string; value: number | null; lines: ReceiptLine[] } | null;
  covered: ReceiptLine[];
  result: { label: string; value: number | null; tone: "" | "is-good" | "is-bad" };
  register: { label: string; value: number | null; detail: string | null } | null;
};

export function receiptModel(
  definition: FormDefinition,
  inputs: Record<string, number | null>,
  totals: Totals,
): Receipt {
  const { values } = evaluateDefinition(definition, inputs, totals.counted, totals.opening);
  const fields = definition.fields;
  const labels: Record<string, string> = {
    counted: "Geteld",
    opening: "Startsaldo",
    ...Object.fromEntries(fields.map((f) => [f.key, f.label])),
  };
  // Without a count the result says nothing yet.
  const result = totals.counted ? totals.result : null;
  const waiting = !totals.counted || totals.cash < 0;
  const shown = (key: string) =>
    waiting && ["cash", "result", "register"].includes(key) ? null : (values[key] ?? null);
  const calculated = (key: string) =>
    fields.find((f) => f.key === key && f.kind === "calculated");
  const resultField = calculated("result");
  const register = calculated("register");
  const [first, ...rest] = resultField?.terms ?? [];
  const need = first?.sign === 1 ? calculated(first.key) : undefined;
  const covered = need ? rest : (resultField?.terms ?? []);
  const explain = (key: string) => {
    const field = calculated(key);
    return field
      ? field.terms
          .map(
            (t, index) =>
              `${t.sign < 0 ? "− " : index ? "+ " : ""}${labels[t.key] ?? t.key} ${euro(shown(t.key))}`,
          )
          .join(" ")
      : null;
  };
  const line = (key: string, sign: ReceiptLine["sign"]): ReceiptLine | null =>
    hiddenForNow(key, values[key])
      ? null
      : { key, sign, label: labels[key] ?? key, value: shown(key), detail: explain(key) };
  const present = (item: ReceiptLine | null): item is ReceiptLine => item !== null;
  return {
    need: need
      ? {
          label: need.label,
          value: shown(need.key),
          lines: need.terms
            .map((t, index) => line(t.key, t.sign < 0 ? "−" : index ? "+" : ""))
            .filter(present),
        }
      : null,
    covered: covered
      .map((t, index) => line(t.key, t.sign < 0 ? "−" : need || index ? "+" : ""))
      .filter(present),
    result: {
      label:
        result === null
          ? (resultField?.label ?? "Resultaat")
          : result < 0
            ? "Fooi"
            : result > 0
              ? "Tekort"
              : "Sluitend",
      value: result === null ? null : Math.abs(result),
      tone: result === null ? "" : result > 0 ? "is-bad" : "is-good",
    },
    register: register
      ? { label: register.label, value: shown(register.key), detail: explain(register.key) }
      : null,
  };
}
