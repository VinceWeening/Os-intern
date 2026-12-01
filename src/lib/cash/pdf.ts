import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFImage,
  type PDFPage,
  type RGB,
} from "pdf-lib";
import defaultForm from "./default-form.json";
import type { FormDefinition } from "./form-definition";
import { DENOMINATIONS, MONEY_FIELDS, calculate, euro, type CashPayload } from "./model";
import { formulaLabel } from "./presentation";
import { receiptModel, type ReceiptLine } from "./receipt";
import { OS_LOGO_PNG_BASE64 } from "./pdf-logo";

// One A4 page per closing, always: every part has a fixed place, long lists
// are drawn smaller and long notes are shortened, never spilled onto a page 2.

export type ClosingPdfInput = {
  id: string;
  payload: CashPayload;
  employeeName: string;
  location: string;
  status: "draft" | "submitted" | "reviewed";
  firstSubmittedAt: string | null;
  reviewedAt: string | null;
  reviewer: string | null;
};

const [W, H] = [595.28, 841.89];
const MARGIN = 42;
const LEFT = MARGIN;
const RIGHT = W - MARGIN;
const WIDTH = RIGHT - LEFT;
const FOOTER = H - MARGIN; // baseline of the footer text
const INK = rgb(0.106, 0.114, 0.118);
const MUTED = rgb(0.337, 0.329, 0.329);
const FAINT = rgb(0.525, 0.525, 0.545);
const RULE = rgb(0.85, 0.85, 0.86);
const PANEL = rgb(0.953, 0.953, 0.957);
const GOOD = rgb(0.18, 0.416, 0.118);
const GOOD_BG = rgb(0.922, 0.957, 0.89);
const BAD = rgb(0.694, 0.224, 0.106);
const BAD_BG = rgb(0.988, 0.925, 0.902);
const STATUS = { draft: "Concept", submitted: "Ingediend", reviewed: "Gecontroleerd" };

// The standard PDF fonts only know WinAnsi characters: everything else is
// replaced so a name or note can never break the download.
const WIN_ANSI_EXTRA = "€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ";
export function pdfText(value: string): string {
  return [...value.normalize("NFC")]
    .map((char) => {
      const code = char.codePointAt(0)!;
      if ((code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff)) return char;
      if (WIN_ANSI_EXTRA.includes(char)) return char;
      if (char === "−") return "–";
      if (char === "→") return "->";
      if (/\s/.test(char)) return " ";
      const plain = char.normalize("NFD").replace(/[̀-ͯ]/g, "");
      return /^[\x20-\x7e]+$/.test(plain) ? plain : "?";
    })
    .join("");
}

type Fonts = { regular: PDFFont; bold: PDFFont };
type TextOptions = { size: number; font: PDFFont; color?: RGB; align?: "left" | "right"; width?: number };

function fit(value: string, font: PDFFont, size: number, width: number) {
  let text = pdfText(value);
  if (font.widthOfTextAtSize(text, size) <= width) return text;
  while (text.length > 1 && font.widthOfTextAtSize(`${text}…`, size) > width) text = text.slice(0, -1);
  return `${text.trimEnd()}…`;
}
// `top` is the baseline, measured from the top of the page.
function draw(page: PDFPage, value: string, x: number, top: number, options: TextOptions) {
  const text = options.width ? fit(value, options.font, options.size, options.width) : pdfText(value);
  const width = options.font.widthOfTextAtSize(text, options.size);
  page.drawText(text, {
    x: options.align === "right" ? x - width : x,
    y: H - top,
    size: options.size,
    font: options.font,
    color: options.color ?? INK,
  });
}
function rule(page: PDFPage, from: number, to: number, top: number, thickness = 0.6, color = RULE) {
  page.drawLine({ start: { x: from, y: H - top }, end: { x: to, y: H - top }, thickness, color });
}
function box(page: PDFPage, x: number, top: number, width: number, height: number, fill: RGB, border?: RGB) {
  page.drawRectangle({
    x,
    y: H - top - height,
    width,
    height,
    color: fill,
    borderColor: border,
    borderWidth: border ? 0.6 : 0,
  });
}
function wrap(value: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = [];
  for (const paragraph of value.split(/\r?\n/)) {
    let current = "";
    for (const word of pdfText(paragraph).split(" ").filter(Boolean)) {
      const next = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) <= width) current = next;
      else {
        if (current) lines.push(current);
        current = font.widthOfTextAtSize(word, size) <= width ? word : fit(word, font, size, width);
      }
    }
    lines.push(current);
  }
  while (lines.length > 1 && lines[lines.length - 1] === "") lines.pop();
  return lines;
}

const stampFormat = new Intl.DateTimeFormat("nl-NL", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Amsterdam",
});
const stamp = (value: string | Date) => stampFormat.format(new Date(value)).replace(".", "");
export function longDate(workDate: string) {
  return new Date(`${workDate}T12:00:00Z`).toLocaleDateString("nl-NL", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

function drawClosing(page: PDFPage, fonts: Fonts, logo: PDFImage, input: ClosingPdfInput, made: Date) {
  const { regular, bold } = fonts;
  const payload = input.payload;
  const totals = calculate(payload);
  // Older drafts without a stored form follow the standard calculation.
  const definition = payload.form_schema ?? (defaultForm as FormDefinition);
  const inputs = payload.form_schema
    ? (payload.custom_inputs ?? {})
    : Object.fromEntries(MONEY_FIELDS.map((f) => [f.key, payload[f.key]]));
  const receipt = receiptModel(definition, inputs, totals);
  const registerField = definition.fields.find((f) => f.key === "register");

  // Header
  const logoWidth = 112;
  const logoHeight = (logoWidth * logo.height) / logo.width;
  page.drawImage(logo, { x: RIGHT - logoWidth, y: H - MARGIN - logoHeight + 4, width: logoWidth, height: logoHeight });
  draw(page, "OS STEAKHOUSE  ·  KASSA-AFSLAG", LEFT, MARGIN + 6, { size: 7.5, font: bold, color: MUTED });
  draw(page, "Kastellingformulier", LEFT, MARGIN + 32, { size: 22, font: bold });
  draw(page, `${input.location}  ·  ${longDate(payload.work_date)}`, LEFT, MARGIN + 50, {
    size: 11,
    font: regular,
    color: MUTED,
    width: WIDTH - logoWidth - 16,
  });
  rule(page, LEFT, RIGHT, MARGIN + 66, 1, INK);

  // Who, status and when
  const metaTop = MARGIN + 84;
  const meta: [string, string, string | null][] = [
    ["Medewerker", input.employeeName, null],
    ["Status", STATUS[input.status], null],
    ["Ingediend", input.firstSubmittedAt ? stamp(input.firstSubmittedAt) : "Nog niet", null],
    [
      "Gecontroleerd",
      input.reviewedAt ? stamp(input.reviewedAt) : "Nog niet",
      input.reviewedAt && input.reviewer ? `door ${input.reviewer}` : null,
    ],
  ];
  const metaWidth = WIDTH / 4;
  meta.forEach(([label, value, extra], index) => {
    const x = LEFT + index * metaWidth;
    draw(page, label.toUpperCase(), x, metaTop, { size: 7, font: bold, color: FAINT });
    draw(page, value, x, metaTop + 14, { size: 10, font: regular, width: metaWidth - 10 });
    if (extra) draw(page, extra, x, metaTop + 26, { size: 8, font: regular, color: MUTED, width: metaWidth - 10 });
  });

  // Outcome and register amount
  const tileTop = metaTop + 40;
  const tileHeight = 64;
  const tileWidth = (WIDTH - 12) / 2;
  const tone = receipt.result.tone;
  box(page, LEFT, tileTop, tileWidth, tileHeight, tone === "is-bad" ? BAD_BG : tone === "is-good" ? GOOD_BG : PANEL);
  const toneColor = tone === "is-bad" ? BAD : tone === "is-good" ? GOOD : INK;
  draw(page, receipt.result.label, LEFT + 14, tileTop + 18, { size: 9, font: bold, color: toneColor });
  draw(page, euro(receipt.result.value), LEFT + 14, tileTop + 42, { size: 21, font: bold, color: toneColor });
  draw(
    page,
    totals.result === null || !totals.counted
      ? "Nog niet alle bedragen zijn ingevuld."
      : totals.result > 0
        ? "Er is minder geld dan de omzet vraagt."
        : totals.result < 0
          ? "Er is meer geld dan de omzet vraagt."
          : "Geld en omzet sluiten precies.",
    LEFT + 14,
    tileTop + 56,
    { size: 7.5, font: regular, color: MUTED, width: tileWidth - 28 },
  );
  const registerX = LEFT + tileWidth + 12;
  box(page, registerX, tileTop, tileWidth, tileHeight, PANEL);
  draw(page, "In te vullen in de kassa", registerX + 14, tileTop + 18, { size: 9, font: bold });
  draw(page, euro(totals.register), registerX + 14, tileTop + 42, { size: 21, font: bold });
  if (registerField)
    draw(page, formulaLabel(registerField, definition.fields), registerX + 14, tileTop + 56, {
      size: 7.5,
      font: regular,
      color: MUTED,
      width: tileWidth - 28,
    });

  // Two columns: the calculation and the counted money
  const columnsTop = tileTop + tileHeight + 30;
  const leftWidth = WIDTH * 0.55;
  const rightX = LEFT + leftWidth + 24;
  const rightWidth = RIGHT - rightX;
  draw(page, "BEREKENING", LEFT, columnsTop, { size: 7.5, font: bold, color: MUTED });
  draw(page, "GETELD GELD PER COUPURE", rightX, columnsTop, { size: 7.5, font: bold, color: MUTED });

  type Row = { kind: "line"; line: ReceiptLine } | { kind: "total" | "result"; label: string; value: number | null };
  const rows: Row[] = [
    ...(receipt.need ? receipt.need.lines.map((line) => ({ kind: "line" as const, line })) : []),
    ...(receipt.need ? [{ kind: "total" as const, label: receipt.need.label, value: receipt.need.value }] : []),
    ...receipt.covered.map((line) => ({ kind: "line" as const, line })),
    { kind: "result", label: receipt.result.label, value: receipt.result.value },
  ];
  // A long custom form is drawn tighter so the notes keep room.
  const reserveForNotes = 92;
  const available = FOOTER - 24 - reserveForNotes - (columnsTop + 16);
  const needed = rows.reduce((sum, row) => sum + 17 + (row.kind === "line" && row.line.detail ? 9 : 0), 0);
  const scale = Math.min(1, Math.max(0.62, available / needed));
  const size = 9.5 * Math.max(scale, 0.84);
  let top = columnsTop + 16;
  for (const row of rows) {
    const step = 17 * scale;
    if (row.kind === "line") {
      top += step - 4 * scale;
      draw(page, row.line.sign === "−" ? "–" : row.line.sign, LEFT, top, { size, font: regular, color: MUTED });
      draw(page, row.line.label, LEFT + 13, top, { size, font: regular, width: leftWidth - 110 });
      draw(page, euro(row.line.value), LEFT + leftWidth, top, { size, font: regular, align: "right" });
      if (row.line.detail) {
        top += 9 * scale;
        draw(page, row.line.detail, LEFT + 13, top, { size: 7 * Math.max(scale, 0.86), font: regular, color: FAINT, width: leftWidth - 13 });
      }
      top += 4 * scale;
    } else if (row.kind === "total") {
      rule(page, LEFT, LEFT + leftWidth, top + 2);
      top += step;
      draw(page, row.label, LEFT + 13, top, { size, font: bold, width: leftWidth - 110 });
      draw(page, euro(row.value), LEFT + leftWidth, top, { size, font: bold, align: "right" });
      top += 5 * scale;
    } else {
      top += 6;
      const color = tone === "is-bad" ? BAD : tone === "is-good" ? GOOD : INK;
      box(page, LEFT - 6, top, leftWidth + 12, 22, tone === "is-bad" ? BAD_BG : tone === "is-good" ? GOOD_BG : PANEL);
      draw(page, row.label, LEFT + 13, top + 15, { size: 10, font: bold, color });
      draw(page, euro(row.value), LEFT + leftWidth, top + 15, { size: 10, font: bold, color, align: "right" });
      top += 22;
    }
  }
  const leftBottom = top;

  // Counted money per denomination
  let rightTop = columnsTop + 16;
  const amountX = RIGHT;
  const countX = rightX + rightWidth * 0.52;
  draw(page, "Coupure", rightX, rightTop, { size: 7.5, font: bold, color: FAINT });
  draw(page, "Aantal", countX, rightTop, { size: 7.5, font: bold, color: FAINT, align: "right" });
  draw(page, "Bedrag", amountX, rightTop, { size: 7.5, font: bold, color: FAINT, align: "right" });
  rightTop += 5;
  rule(page, rightX, RIGHT, rightTop);
  for (const denomination of DENOMINATIONS) {
    const quantity = payload.counts[denomination] ?? 0;
    rightTop += 13.5;
    const color = quantity ? INK : FAINT;
    draw(page, euro(denomination), rightX, rightTop, { size: 9, font: regular, color });
    draw(page, String(quantity), countX, rightTop, { size: 9, font: regular, color, align: "right" });
    draw(page, euro(denomination * quantity), amountX, rightTop, { size: 9, font: regular, color, align: "right" });
  }
  rightTop += 6;
  rule(page, rightX, RIGHT, rightTop);
  const summary: [string, string, boolean][] = [
    ["Totaal geteld", euro(totals.counted), true],
    ["Startsaldo", `– ${euro(totals.opening)}`, false],
    ["Contant geld", euro(totals.cash), true],
  ];
  for (const [label, value, strong] of summary) {
    rightTop += 14;
    draw(page, label, rightX, rightTop, { size: 9, font: strong ? bold : regular });
    draw(page, value, amountX, rightTop, { size: 9, font: strong ? bold : regular, align: "right" });
  }
  const rightBottom = rightTop + 6;

  // Notes take what is left and are shortened when needed.
  const blocks: [string, string][] = [];
  if (payload.opening_reason) blocks.push(["Reden afwijkend startsaldo", payload.opening_reason]);
  if (payload.difference_explanation && totals.result !== null && totals.result > 0)
    blocks.push(["Toelichting tekort", payload.difference_explanation]);
  blocks.push(["Opmerkingen", payload.notes || "Geen opmerkingen."]);
  let notesTop = Math.max(leftBottom, rightBottom) + 22;
  rule(page, LEFT, RIGHT, notesTop - 12);
  const lineHeight = 11.5;
  const headingHeight = 15;
  const room = FOOTER - 24 - notesTop;
  const budget = Math.max(blocks.length, Math.floor((room - blocks.length * (headingHeight + 4)) / lineHeight));
  const wrapped = blocks.map(([, text]) => wrap(text, regular, 9, WIDTH));
  const counts = wrapped.map(() => 0);
  for (let left = budget, changed = true; left > 0 && changed; ) {
    changed = false;
    wrapped.forEach((lines, index) => {
      if (left > 0 && counts[index] < lines.length) {
        counts[index]++;
        left--;
        changed = true;
      }
    });
  }
  blocks.forEach(([title], index) => {
    draw(page, title.toUpperCase(), LEFT, notesTop, { size: 7.5, font: bold, color: MUTED });
    notesTop += headingHeight - 2;
    const lines = wrapped[index].slice(0, Math.max(1, counts[index]));
    if (lines.length < wrapped[index].length) {
      // Keep the pointer to the full text visible; shorten the line before it.
      const hint = " … (volledige tekst in de app)";
      const room = WIDTH - regular.widthOfTextAtSize(hint, 9);
      lines[lines.length - 1] = fit(lines[lines.length - 1], regular, 9, room).replace(/…$/, "").trimEnd() + hint;
    }
    for (const line of lines) {
      draw(page, line, LEFT, notesTop, { size: 9, font: regular });
      notesTop += lineHeight;
    }
    notesTop += 6;
  });

  // Footer
  rule(page, LEFT, RIGHT, FOOTER - 12);
  draw(page, `OS Werkplek  ·  PDF gemaakt op ${stamp(made)}  ·  afslag ${input.id.slice(0, 8)}`, LEFT, FOOTER, {
    size: 7,
    font: regular,
    color: FAINT,
  });
  draw(
    page,
    payload.form_schema ? "Berekend met de bij deze telling opgeslagen formulierinstellingen" : "Standaardberekening",
    RIGHT,
    FOOTER,
    { size: 7, font: regular, color: FAINT, align: "right" },
  );
}

export async function renderClosingsPdf(closings: ClosingPdfInput[], made = new Date()): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  const one = closings.length === 1 ? closings[0] : null;
  document.setTitle(
    one ? `Kassa-afslag ${one.location} ${one.payload.work_date}` : `Kassa-afslagen (${closings.length})`,
  );
  document.setAuthor("OS Werkplek");
  document.setProducer("OS Werkplek");
  document.setCreationDate(made);
  const fonts = {
    regular: await document.embedFont(StandardFonts.Helvetica),
    bold: await document.embedFont(StandardFonts.HelveticaBold),
  };
  const logo = await document.embedPng(OS_LOGO_PNG_BASE64);
  for (const closing of closings) drawClosing(document.addPage([W, H]), fonts, logo, closing, made);
  return document.save();
}

function slug(value: string) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

// Vince's naming: "20261108-kassaafslag.pdf". With a location added only when
// two closings share a date: "20261108-kassaafslag-heiloo.pdf".
export function closingPdfName(workDate: string, location?: string) {
  const place = location ? slug(location) : "";
  return `${workDate.replaceAll("-", "")}-kassaafslag${place ? `-${place}` : ""}.pdf`;
}
export function closingPdfNames(closings: { location: string; payload: { work_date: string } }[]) {
  const perDay = new Map<string, number>();
  for (const closing of closings)
    perDay.set(closing.payload.work_date, (perDay.get(closing.payload.work_date) ?? 0) + 1);
  const used = new Set<string>();
  return closings.map((closing, index) => {
    const shared = (perDay.get(closing.payload.work_date) ?? 0) > 1;
    let name = closingPdfName(closing.payload.work_date, shared ? closing.location || "vestiging" : undefined);
    if (used.has(name)) name = name.replace(/\.pdf$/, `-${index + 1}.pdf`);
    used.add(name);
    return name;
  });
}

// Each closing as its own one-page PDF.
export async function renderClosingPdfs(closings: ClosingPdfInput[], made = new Date()) {
  const names = closingPdfNames(closings);
  return Promise.all(
    closings.map(async (closing, index) => ({ name: names[index], data: await renderClosingsPdf([closing], made) })),
  );
}
