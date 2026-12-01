import { requirePermission } from "@/lib/auth/session";
import { closingPdfName, loadClosingPdf, pdfResponse } from "@/lib/cash/closing-pdf";

export const dynamic = "force-dynamic";

// One closing as a one-page PDF download.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { supabase } = await requirePermission("cash.open");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Afslag niet gevonden.", { status: 404 });
  const closing = await loadClosingPdf(supabase, id);
  if (!closing) return new Response("Afslag niet gevonden.", { status: 404 });
  return pdfResponse([closing], closingPdfName(closing.payload.work_date));
}
