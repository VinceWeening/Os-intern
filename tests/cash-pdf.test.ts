import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  closingPdfName,
  closingPdfNames,
  pdfText,
  renderClosingPdfs,
  renderClosingsPdf,
  type ClosingPdfInput,
} from "@/lib/cash/pdf";
import { crc32, createZip } from "@/lib/zip";
import { receiptModel } from "@/lib/cash/receipt";
import defaultForm from "@/lib/cash/default-form.json";
import type { FormDefinition, FormField } from "@/lib/cash/form-definition";
import { MONEY_FIELDS, calculate, type CashPayload } from "@/lib/cash/model";

// Fictitious closings only.
function payload(changes: Partial<CashPayload> = {}): CashPayload {
  return {
    location_id: "10000000-0000-0000-0000-000000000001",
    work_date: "2026-11-08",
    counts: { 10000: 2, 5000: 3, 2000: 4, 1000: 5, 500: 6, 200: 7, 100: 8, 50: 9, 20: 10, 10: 11, 5: 12 },
    opening_cents: 15000,
    opening_reason: "",
    turnover_cents: 152340,
    sold_vouchers_cents: 2500,
    ideal_cents: 12000,
    shop_vouchers_cents: 0,
    redeemed_vouchers_cents: 1500,
    pax_cents: 80000,
    paynl_cents: 23410,
    difference_explanation: "",
    notes: "Fictieve telling voor de test.",
    ...changes,
  };
}
function closing(changes: Partial<ClosingPdfInput> = {}): ClosingPdfInput {
  return {
    id: "30000000-0000-0000-0000-000000000001",
    payload: payload(),
    employeeName: "Testmedewerker A",
    location: "Heiloo",
    status: "reviewed",
    firstSubmittedAt: "2026-11-08T22:41:00Z",
    reviewedAt: "2026-11-09T09:12:00Z",
    reviewer: "Testbeheerder",
    ...changes,
  };
}
async function pages(bytes: Uint8Array) {
  return (await PDFDocument.load(bytes)).getPageCount();
}
// Set PDF_SAMPLE_DIR to look at the generated files yourself.
async function keep(name: string, bytes: Uint8Array) {
  if (process.env.PDF_SAMPLE_DIR) await writeFile(join(process.env.PDF_SAMPLE_DIR, name), bytes);
}

const LONG = "Dit is een fictieve, erg lange toelichting met allerlei details over de avond. ".repeat(50).slice(0, 4000);

function hugeForm(): FormDefinition {
  const extra: FormField[] = Array.from({ length: 26 }, (_, i) => ({
    key: `extra_${i + 1}`,
    label: `Extra betaalwijze met een heel lange omschrijving nummer ${i + 1}`,
    kind: "input",
    required: false,
    minimum: null,
    default: 0,
    terms: [],
  }));
  const calculated = (key: string, label: string, terms: FormField["terms"]): FormField => ({
    key,
    label,
    kind: "calculated",
    required: true,
    minimum: null,
    default: null,
    terms,
  });
  return {
    opening: 15000,
    fields: [
      ...extra,
      calculated("cash", "Contant geld", [{ key: "counted", sign: 1 }, { key: "opening", sign: -1 }]),
      calculated("required", "Totaal benodigd", [{ key: "extra_1", sign: 1 }, { key: "extra_2", sign: 1 }]),
      calculated("result", "Resultaat", [
        { key: "required", sign: 1 },
        ...extra.slice(2).map((f) => ({ key: f.key, sign: -1 as const })),
        { key: "cash", sign: -1 },
      ]),
      calculated("register", "In de kassa", [{ key: "cash", sign: 1 }, { key: "opening", sign: 1 }]),
    ],
  };
}

describe("closing PDF", () => {
  it("is exactly one page for one closing", async () => {
    const bytes = await renderClosingsPdf([closing()], new Date("2026-11-09T10:00:00Z"));
    await keep("afslag-normaal.pdf", bytes);
    expect(await pages(bytes)).toBe(1);
    expect(Buffer.from(bytes.slice(0, 5)).toString()).toBe("%PDF-");
  });

  it("gives every closing of a month its own single page", async () => {
    const month = Array.from({ length: 31 }, (_, i) =>
      closing({
        id: `30000000-0000-0000-0000-${String(i).padStart(12, "0")}`,
        payload: payload({ work_date: `2026-10-${String(i + 1).padStart(2, "0")}` }),
      }),
    );
    expect(await pages(await renderClosingsPdf(month))).toBe(31);
  });

  it("stays on one page with 30 fields, three long notes and unusual characters", async () => {
    const form = hugeForm();
    const bytes = await renderClosingsPdf([
      closing({
        employeeName: "Zoë Ğül 😀 met een uitzonderlijk lange naam die niet past",
        location: "Heerhugowaard",
        status: "submitted",
        reviewedAt: null,
        reviewer: null,
        payload: payload({
          form_schema: form,
          form_definition_id: "40000000-0000-0000-0000-000000000009",
          custom_inputs: Object.fromEntries(
            form.fields.filter((f) => f.kind === "input").map((f, i) => [f.key, 1000 + i]),
          ),
          opening_cents: 17500,
          opening_reason: LONG,
          difference_explanation: LONG,
          notes: `${LONG}\n\nTweede alinea → met pijl − en minteken ✓`,
        }),
      }),
    ]);
    await keep("afslag-uitersten.pdf", bytes);
    expect(await pages(bytes)).toBe(1);
  });

  it("renders a draft without amounts", async () => {
    const empty = payload({
      counts: {},
      turnover_cents: null,
      ideal_cents: null,
      pax_cents: null,
      paynl_cents: null,
      notes: "",
    });
    const bytes = await renderClosingsPdf([
      closing({ status: "draft", firstSubmittedAt: null, reviewedAt: null, reviewer: null, payload: empty }),
    ]);
    await keep("afslag-concept.pdf", bytes);
    expect(await pages(bytes)).toBe(1);
  });

  it("only uses characters the PDF fonts can show", () => {
    expect(pdfText("Zoë − 5 € → ok 😀")).toBe("Zoë – 5 € -> ok ?");
    // ü exists in the PDF font, Ğ does not.
    expect(pdfText("Ğül")).toBe("Gül");
  });

  it("names files jjjjMMdd-kassaafslag, adding the location only when a day has two", () => {
    expect(closingPdfName("2026-11-08")).toBe("20261108-kassaafslag.pdf");
    const day = (work_date: string, location: string) => ({ location, payload: { work_date } });
    expect(
      closingPdfNames([day("2026-11-07", "Heiloo"), day("2026-11-08", "Heiloo"), day("2026-11-08", "Heerhugowaard")]),
    ).toEqual(["20261107-kassaafslag.pdf", "20261108-kassaafslag-heiloo.pdf", "20261108-kassaafslag-heerhugowaard.pdf"]);
  });

  it("packs a month as a folder of single-page PDFs that unzips intact", async () => {
    const files = await renderClosingPdfs([
      closing({ payload: payload({ work_date: "2026-11-07" }) }),
      closing({ id: "30000000-0000-0000-0000-000000000002" }),
    ]);
    const zip = createZip(files.map((file) => ({ name: `202611-kassaafslagen/${file.name}`, data: file.data })));
    // Read the archive back with the central directory, as an unzip tool does.
    const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
    const end = zip.length - 22;
    expect(view.getUint32(end, true)).toBe(0x06054b50);
    expect(view.getUint16(end + 10, true)).toBe(2);
    let at = view.getUint32(end + 16, true);
    const names: string[] = [];
    for (let i = 0; i < 2; i++) {
      const size = view.getUint32(at + 20, true);
      const nameLength = view.getUint16(at + 28, true);
      const local = view.getUint32(at + 42, true);
      names.push(new TextDecoder().decode(zip.slice(at + 46, at + 46 + nameLength)));
      const dataStart = local + 30 + view.getUint16(local + 26, true);
      const data = zip.slice(dataStart, dataStart + size);
      expect(crc32(data)).toBe(view.getUint32(at + 16, true));
      expect(await pages(data)).toBe(1);
      at += 46 + nameLength;
    }
    expect(names).toEqual(["202611-kassaafslagen/20261107-kassaafslag.pdf", "202611-kassaafslagen/20261108-kassaafslag.pdf"]);
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
    await keep("202611-kassaafslagen.zip", zip);
  });
});

describe("receipt model", () => {
  it("follows the paper order and shows a tip as a positive amount", () => {
    const value = payload();
    const totals = calculate(value);
    const receipt = receiptModel(
      defaultForm as FormDefinition,
      Object.fromEntries(MONEY_FIELDS.map((f) => [f.key, value[f.key]])),
      totals,
    );
    // Counted € 540,20 − opening € 150,00 = € 390,20 cash.
    expect(totals.result).toBe(-1090);
    expect(receipt.result).toEqual({ label: "Fooi", value: 1090, tone: "is-good" });
    expect(receipt.need?.value).toBe(154840);
    // Shop vouchers at exactly 0 are hidden for now, like on screen.
    expect(receipt.covered.map((line) => line.key)).not.toContain("shop_vouchers_cents");
    expect(receipt.covered.at(-1)).toMatchObject({ key: "cash", sign: "−", value: 39020 });
  });
});
