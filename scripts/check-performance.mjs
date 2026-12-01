// Checks exported browser timings. Does not log in or read account data.
import { readFile } from "node:fs/promises";

const budgets = JSON.parse(await readFile(new URL("../src/lib/performance/budgets.json", import.meta.url)));
const file = process.argv[2];
if (!file) throw new Error("Geef een JSON-bestand met browsermetingen op.");
const samples = JSON.parse(await readFile(file, "utf8"));
const limits = {
  document: budgets.coldPageMs,
  navigation: budgets.warmPageMs,
  feedback: budgets.interactionMs,
};
const checks = samples.filter((sample) => Object.hasOwn(limits, sample.kind));
if (!checks.length) throw new Error("Geen document-, navigatie- of interactiemetingen gevonden.");
let failed = false;
for (const sample of checks) {
  const limit = limits[sample.kind];
  const pass = Number.isFinite(sample.ms) && sample.ms <= limit;
  failed ||= !pass;
  console.log(JSON.stringify({ kind: sample.kind, route: sample.route, ms: sample.ms, limitMs: limit, pass }));
}
process.exitCode = failed ? 1 : 0;
