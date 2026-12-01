import { calculate, euro } from "./model";
import { longDate, type ClosingPdfInput } from "./pdf";

// Subject and body of the backup e-mail; the PDF itself is the attachment.
const escape = (value: string) =>
  value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

export function backupMessage(closing: ClosingPdfInput) {
  const totals = calculate(closing.payload);
  const day = longDate(closing.payload.work_date);
  const outcome =
    totals.result === null
      ? ["Resultaat", "nog niet compleet"]
      : totals.result < 0
        ? ["Fooi", euro(-totals.result)]
        : totals.result > 0
          ? ["Tekort", euro(totals.result)]
          : ["Resultaat", "sluitend"];
  const reviewed = closing.reviewedAt
    ? new Intl.DateTimeFormat("nl-NL", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Europe/Amsterdam",
      }).format(new Date(closing.reviewedAt))
    : "";
  const rows: [string, string][] = [
    ["Vestiging", closing.location],
    ["Werkdatum", day],
    ["Medewerker", closing.employeeName],
    [outcome[0], outcome[1]],
    ["In te vullen in de kassa", euro(totals.register)],
    ["Gecontroleerd", `${reviewed}${closing.reviewer ? ` door ${closing.reviewer}` : ""}`.trim() || "—"],
  ];
  const subject = `Kassa-afslag ${closing.location} · ${day} · gecontroleerd`;
  const text = [
    "Backup van een gecontroleerde kassa-afslag. De volledige afslag staat als PDF in de bijlage.",
    "",
    ...rows.map(([label, value]) => `${label}: ${value}`),
    "",
    "Automatisch verstuurd door OS Werkplek.",
  ].join("\n");
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#1b1d1e">
<p>Backup van een gecontroleerde kassa-afslag. De volledige afslag staat als PDF in de bijlage.</p>
<table cellpadding="6" style="border-collapse:collapse">${rows
    .map(
      ([label, value]) =>
        `<tr><td style="color:#565454">${escape(label)}</td><td><strong>${escape(value)}</strong></td></tr>`,
    )
    .join("")}</table>
<p style="color:#86868b;font-size:12px">Automatisch verstuurd door OS Werkplek.</p>
</div>`;
  return { subject, text, html };
}
