import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { closingToDraft, validateDraft, type CashClosing } from "./model";
import { monthRange } from "./report";
import { createZip } from "@/lib/zip";
import { closingPdfName, renderClosingPdfs, renderClosingsPdf, type ClosingPdfInput } from "./pdf";

type Client = SupabaseClient<Database>;

// Counts, reviewer and location for closings the signed-in user may read.
// Row Level Security applies, exactly as on the detail page.
async function assemble(supabase: Client, closings: CashClosing[]): Promise<ClosingPdfInput[]> {
  if (!closings.length) return [];
  const ids = closings.map((closing) => closing.id);
  const [lines, reviews, locations] = await Promise.all([
    supabase
      .from("cash_count_lines")
      .select("closing_id, denomination_cents, quantity")
      .in("closing_id", ids),
    supabase
      .from("closing_events")
      .select("closing_id, actor_name, occurred_at")
      .in("closing_id", ids)
      .eq("action", "reviewed")
      .order("occurred_at", { ascending: false }),
    supabase.from("locations").select("id, name"),
  ]);
  if (lines.error || reviews.error || locations.error) throw new Error("CLOSING_PDF_UNAVAILABLE");
  return closings.map((closing) => {
    const counts = Object.fromEntries(
      (lines.data ?? [])
        .filter((line) => line.closing_id === closing.id)
        .map((line) => [line.denomination_cents, line.quantity]),
    );
    const reviewer =
      (reviews.data ?? []).find((event) => event.closing_id === closing.id)?.actor_name ?? null;
    return {
      id: closing.id,
      // The same conversion as the detail page, so PDF and screen agree.
      payload: validateDraft(closingToDraft(closing, counts), false, closing.opening_default_cents).payload,
      employeeName: closing.employee_name,
      location: locations.data?.find((l) => l.id === closing.location_id)?.name ?? "",
      status: closing.status,
      firstSubmittedAt: closing.first_submitted_at,
      reviewedAt: closing.reviewed_at,
      reviewer,
    };
  });
}

export async function loadClosingPdf(supabase: Client, id: string): Promise<ClosingPdfInput | null> {
  const { data, error } = await supabase.from("cash_closings").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error("CLOSING_PDF_UNAVAILABLE");
  if (!data) return null;
  return (await assemble(supabase, [data]))[0];
}

// Submitted and reviewed closings of one month, oldest day first.
export async function loadMonthPdfs(
  supabase: Client,
  month: string,
  locationId: string | null,
  reviewedOnly = false,
): Promise<ClosingPdfInput[]> {
  const range = monthRange(month);
  if (!range) return [];
  let query = supabase
    .from("cash_closings")
    .select("*")
    .gte("work_date", range.from)
    .lte("work_date", range.to)
    .in("status", reviewedOnly ? ["reviewed"] : ["submitted", "reviewed"])
    .order("work_date", { ascending: true })
    .limit(120);
  if (locationId) query = query.eq("location_id", locationId);
  const { data, error } = await query;
  if (error) throw new Error("CLOSING_PDF_UNAVAILABLE");
  const closings = await assemble(supabase, data ?? []);
  return closings.sort(
    (a, b) =>
      a.payload.work_date.localeCompare(b.payload.work_date) || a.location.localeCompare(b.location, "nl"),
  );
}

export async function pdfResponse(closings: ClosingPdfInput[], fileName: string) {
  const bytes = await renderClosingsPdf(closings);
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "private, no-store",
    },
  });
}

// A folder (ZIP) with one single-page PDF per closing.
export async function zipResponse(closings: ClosingPdfInput[], folder: string) {
  const files = await renderClosingPdfs(closings);
  const zip = createZip(files.map((file) => ({ name: `${folder}/${file.name}`, data: file.data })));
  return new Response(new Uint8Array(zip), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${folder}.zip"`,
      "Cache-Control": "private, no-store",
    },
  });
}

export { closingPdfName };
