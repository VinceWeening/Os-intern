import { requirePermission } from "@/lib/auth/session";
import { loadMonthPdfs, zipResponse } from "@/lib/cash/closing-pdf";
import { currentMonth, isMonth } from "@/lib/cash/month";

export const dynamic = "force-dynamic";

// Every submitted or reviewed closing of a month as a folder (ZIP) with one
// single-page PDF per closing, named like 20261108-kassaafslag.pdf.
export async function GET(request: Request) {
  const { supabase } = await requirePermission("cash.open");
  const params = new URL(request.url).searchParams;
  const requested = params.get("maand");
  const month = isMonth(requested) ? requested : currentMonth();
  const location = params.get("vestiging");
  const locationId = location && /^[0-9a-f-]{36}$/i.test(location) ? location : null;
  const reviewedOnly = params.get("status") === "reviewed";
  const closings = await loadMonthPdfs(supabase, month, locationId, reviewedOnly);
  if (!closings.length)
    return new Response("Geen afslagen voor deze selectie.", { status: 404 });
  const place =
    locationId && closings[0].location
      ? `-${closings[0].location.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`
      : "";
  return zipResponse(closings, `${month.replace("-", "")}-kassaafslagen${place}`);
}
