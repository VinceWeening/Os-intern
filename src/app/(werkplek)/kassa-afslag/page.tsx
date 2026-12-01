import { PageReady } from "@/components/page-performance";
import Link from "next/link";
import { requirePermission } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { LocalDrafts } from "@/components/cash/local-drafts";
import { MonthTable } from "@/components/cash/month-table";
import { monthRange } from "@/lib/cash/report";
import { daysDescending, isMonth, monthName, recentCashDays, selectCashLocation } from "@/lib/cash/month";
import { amsterdamWorkDate } from "@/lib/dates";
import "./cash.css";

export const metadata = { title: "Kassa-afslag" };
export const dynamic = "force-dynamic";

export default async function CashPage({
  searchParams,
}: {
  searchParams: Promise<{
    maand?: string;
    vestiging?: string;
    datum?: string;
    status?: string;
    melding?: string;
    backup?: string;
  }>;
}) {
  const { supabase, role, user, profile } = await requirePermission("cash.open");
  const filters = await searchParams;
  const today = amsterdamWorkDate();
  // Older links with ?datum=… open the month of that date.
  const dateMonth = /^\d{4}-\d{2}-\d{2}$/.test(filters.datum ?? "")
    ? filters.datum!.slice(0, 7)
    : undefined;
  const month = isMonth(filters.maand) ? filters.maand : isMonth(dateMonth) ? dateMonth : null;
  const recentDays = recentCashDays(today);
  const range = month ? monthRange(month)! : { from: recentDays[3], to: today };
  const { data: locations, error } = await supabase.from("locations").select("id, name").order("name");
  if (error) throw new Error("LOCATIONS_UNAVAILABLE");
  const location = selectCashLocation(locations ?? [], filters.vestiging, profile.default_location_id);
  const statusFilter = (["draft", "submitted", "reviewed"] as const).find(
    (status) => status === filters.status,
  );

  // RLS decides what is visible: own closings, colleagues' recent ones, or
  // the full archive. Explicit archive links keep their original period.
  let query = supabase
    .from("cash_closings")
    .select(
      "id, location_id, work_date, employee_name, status, result_cents, updated_at",
    )
    .gte("work_date", range.from)
    .lte("work_date", range.to)
    .order("work_date", { ascending: false })
    .order("updated_at", { ascending: false })
    .limit(500);
  if (location) query = query.eq("location_id", location.id);
  if (statusFilter) query = query.eq("status", statusFilter);
  const canReview = hasPermission(role, "cash.review");
  const [{ data: closings, error: closingError }, settings] =
    await Promise.all([
      query,
      role.is_admin
        ? supabase.from("backup_settings").select("email, enabled").maybeSingle()
        : Promise.resolve(null),
    ]);
  if (closingError) throw new Error("CLOSINGS_UNAVAILABLE");
  const rows = location ? (closings ?? []) : [];

  // Latest backup e-mail per reviewed closing (reviewers only). Optional:
  // the overview keeps working when this is not available.
  const reviewed = rows.filter((row) => row.status === "reviewed").map((row) => row.id);
  const lastBackup = new Map<string, "sent" | "failed">();
  if (canReview && reviewed.length) {
    const { data } = await supabase
      .from("cash_closing_backups")
      .select("closing_id, status, occurred_at")
      .in("closing_id", reviewed)
      .order("occurred_at", { ascending: false });
    for (const item of data ?? [])
      if (!lastBackup.has(item.closing_id)) lastBackup.set(item.closing_id, item.status);
  }

  const columns = location ? [location] : [];
  const title = month ? monthName(month) : "Laatste vier dagen";
  const showEmptyDays = Boolean(location) && hasPermission(role, "cash.archive") && !statusFilter;
  const days = [
    ...new Set([
      ...(showEmptyDays ? (month ? daysDescending(month, today) : recentDays) : []),
      ...rows.map((row) => row.work_date),
    ]),
  ]
    .sort()
    .reverse();
  const finals = rows.filter((row) => row.status !== "draft");
  const toReview = rows.filter((row) => row.status === "submitted").length;
  const drafts = rows.length - finals.length;
  const missing = showEmptyDays
    ? days
        .filter((day) => day < today)
        .reduce(
          (count, day) =>
            count +
            columns.filter(
              (location) =>
                !finals.some(
                  (row) => row.work_date === day && row.location_id === location.id,
                ),
            ).length,
          0,
        )
    : null;
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">DE AVOND NETJES AFRONDEN</span>
          <h1>
            Kassa-afslag<span>.</span>
          </h1>
          <p>Recente afslagen per vestiging.</p>
        </div>
        {hasPermission(role, "cash.submit") ? (
          <Link className="button primary" href="/kassa-afslag/nieuw">
            ＋ Nieuwe afslag
          </Link>
        ) : null}
      </div>
      {filters.melding === "ingediend" ? (
        <p className="notice success" role="status">
          Afslag definitief ingediend.
        </p>
      ) : null}
      {filters.melding === "gecontroleerd" ? (
        <p
          className={`notice ${filters.backup === "mislukt" ? "error" : "success"}`}
          role="status"
        >
          {filters.backup === "verstuurd"
            ? "Afslag gecontroleerd. De PDF is als backup gemaild."
            : filters.backup === "mislukt"
              ? "Afslag gecontroleerd, maar de backupmail is niet verstuurd. Open de afslag om het opnieuw te proberen."
              : "Afslag gemarkeerd als gecontroleerd."}
        </p>
      ) : null}
      {hasPermission(role, "cash.read_all") &&
      !hasPermission(role, "cash.archive") ? (
        <p className="form-help archive-hint">
          Afslagen van collega’s zie je tot 2 dagen terug. Via een directe link kun je ook je oudere eigen afslagen openen.
        </p>
      ) : null}
      <LocalDrafts userId={user.id} />
      <form className="panel cash-filters" method="get">
        {month ? <input type="hidden" name="maand" value={month} /> : null}
        <div>
          <label htmlFor="vestiging">Vestiging</label>
          <select
            id="vestiging"
            name="vestiging"
            defaultValue={location?.id ?? ""}
          >
            {!location ? <option value="">Geen vestiging</option> : null}
            {locations?.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="status">Status</label>
          <select id="status" name="status" defaultValue={statusFilter ?? ""}>
            <option value="">Alle statussen</option>
            <option value="draft">Concept</option>
            <option value="submitted">Ingediend</option>
            <option value="reviewed">Gecontroleerd</option>
          </select>
        </div>
        <button className="button secondary">Tonen</button>
        <Link className="text-link" href="/kassa-afslag">
          Wissen
        </Link>
      </form>
      <section className="panel month-overview" aria-labelledby="month-title">
        <div className="month-overview-head">
          <div>
            <h2 id="month-title">{title}</h2>
            <p className="month-summary">
              {finals.length} {finals.length === 1 ? "afslag" : "afslagen"}
              {toReview ? ` · ${toReview} te controleren` : ""}
              {drafts ? ` · ${drafts} ${drafts === 1 ? "concept" : "concepten"}` : ""}
              {missing ? ` · ${missing}× geen afslag` : ""}
            </p>
          </div>
        </div>
        {days.length ? (
          <MonthTable
            days={days}
            columns={columns}
            rows={rows}
            today={today}
            backups={lastBackup}
          />
        ) : (
          <div className="cash-empty">
            <h2>Geen afslagen in deze periode.</h2>
            <p>Kies een andere vestiging of pas het statusfilter aan.</p>
          </div>
        )}
      </section>
      {settings && !settings.error && settings.data ? (
        <p className="form-help backup-hint">
          Backup-mail:{" "}
          {settings.data.enabled
            ? `aan, elke gecontroleerde afslag gaat als PDF naar ${settings.data.email}`
            : "uit"}{" "}
          · <Link className="text-link" href="/formulierbeheer#backup">instellen</Link>
        </p>
      ) : null}
      <p className="form-help">
        Concepten die nooit zijn ingediend worden na 3 dagen zonder wijziging
        automatisch opgeruimd. Ingediende en heropende afsluitingen blijven
        bewaard.
      </p>
      <PageReady />
    </>
  );
}
