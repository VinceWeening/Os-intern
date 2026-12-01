import { PageReady } from "@/components/page-performance";
import Link from "next/link";
import { requirePermission } from "@/lib/auth/session";
import { amsterdamWorkDate } from "@/lib/dates";
import { euro } from "@/lib/cash/model";
import {
  monthRange,
  shortageOf,
  summarize,
  tipOf,
  type ReportTotals,
} from "@/lib/cash/report";
import { resultTone } from "@/components/cash/cash-sheet";
import { MonthTabs } from "@/components/cash/month-tabs";
import { dayLabel, monthName, reportPeriod, selectCashLocation } from "@/lib/cash/month";
import { MonthReviewReminder } from "@/components/cash/month-review-reminder";
import "../kassa-afslag/cash.css";
import "./report.css";

export const metadata = { title: "Rapportage" };
export const dynamic = "force-dynamic";

function TotalsCard({
  title,
  totals,
}: {
  title: string;
  totals: ReportTotals;
}) {
  return (
    <section className="panel report-card report-month-totals">
      <h2>{title}</h2>
      <p className="report-count">
        {totals.closings} {totals.closings === 1 ? "afslag" : "afslagen"}
      </p>
      <div className="report-highlights">
        <div className="is-good">
          <span>Fooi totaal</span>
          <strong>{euro(totals.tips)}</strong>
        </div>
        <div className={totals.shortages ? "is-bad" : "is-good"}>
          <span>{totals.shortages ? "Tekort totaal" : "Tekorten"}</span>
          <strong>{totals.shortages ? euro(totals.shortages) : "Geen"}</strong>
        </div>
      </div>
      <dl className="report-lines">
        <div>
          <dt>Omzet</dt>
          <dd>{euro(totals.turnover)}</dd>
        </div>
        <div>
          <dt>Contant</dt>
          <dd>{euro(totals.cash)}</dd>
        </div>
        <div>
          <dt>PAX</dt>
          <dd>{euro(totals.pax)}</dd>
        </div>
        <div>
          <dt>Pay.nl</dt>
          <dd>{euro(totals.paynl)}</dd>
        </div>
        <div>
          <dt>iDEAL</dt>
          <dd>{euro(totals.ideal)}</dd>
        </div>
        <div>
          <dt>Bonnen</dt>
          <dd>{euro(totals.vouchers)}</dd>
        </div>
        <div>
          <dt>In de kassa</dt>
          <dd>{euro(totals.register)}</dd>
        </div>
      </dl>
    </section>
  );
}

export default async function ReportPage({
  searchParams,
}: {
  searchParams: Promise<{ maand?: string; vestiging?: string; controle?: string }>;
}) {
  const { supabase, profile, user } = await requirePermission("cash.reports");
  const params = await searchParams;
  const { current, month, reminderMonth } = reportPeriod(amsterdamWorkDate(), params.maand);
  const range = monthRange(month)!;
  const previousRange = reminderMonth ? monthRange(reminderMonth) : null;
  const [report, locations, previousReport] = await Promise.all([
    supabase.rpc("cash_report", { p_from: range.from, p_to: range.to }),
    supabase.from("locations").select("id, name").order("name"),
    previousRange
      ? supabase.rpc("cash_report", { p_from: previousRange.from, p_to: previousRange.to })
          .eq("status", "submitted").select("id, location_id")
      : null,
  ]);
  if (report.error || locations.error) throw new Error("REPORT_UNAVAILABLE");
  const location = selectCashLocation(locations.data ?? [], params.vestiging, profile.default_location_id);
  const pending = params.controle === "open";
  const locationRows = (report.data ?? []).filter((row) => row.location_id === location?.id);
  const submitted = locationRows.filter((row) => row.status === "submitted");
  const rows = pending ? submitted : locationRows.filter((row) => row.status === "reviewed");
  const query = new URLSearchParams({ maand: month });
  if (location) query.set("vestiging", location.id);
  const openCount = (previousReport?.data ?? []).filter(
    (row) => row.location_id === location?.id,
  ).length;
  const previousQuery = new URLSearchParams(query);
  if (reminderMonth) previousQuery.set("maand", reminderMonth);
  previousQuery.set("controle", "open");
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">INZICHT PER MAAND</span>
          <h1>
            Rapportage<span>.</span>
          </h1>
          <p>{pending ? "Afslagen die wachten op controle" : "Gecontroleerde afslagen"} · {monthName(month)}</p>
        </div>
      </div>
      <form className="panel cash-filters" method="get">
        {params.maand || pending ? <input type="hidden" name="maand" value={month} /> : null}
        {pending ? <input type="hidden" name="controle" value="open" /> : null}
        <div>
          <label htmlFor="vestiging">Vestiging</label>
          <select
            id="vestiging"
            name="vestiging"
            defaultValue={location?.id ?? ""}
          >
            {!location ? <option value="">Geen vestiging</option> : null}
            {locations.data?.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </div>
        <button className="button secondary">Tonen</button>
        <Link className="text-link" href={location ? `/rapportage?vestiging=${location.id}` : "/rapportage"}>
          Standaardmaand
        </Link>
      </form>
      <MonthTabs
        basePath="/rapportage"
        month={month}
        current={current}
        params={{ vestiging: location?.id }}
      />
      {previousReport?.error ? (
        <p className="notice error" role="status">Het aantal openstaande controles van de vorige maand kon niet worden opgehaald.</p>
      ) : null}
      {reminderMonth && location && openCount > 0 && !pending ? (
        <MonthReviewReminder
          reminderId={`cash-review:${user.id}:${location.id}:${reminderMonth}`}
          month={monthName(reminderMonth)}
          location={location.name}
          count={openCount}
          href={`/rapportage?${previousQuery}`}
        />
      ) : null}
      {!pending && submitted.length ? (
        <p className="notice report-review-notice">
          <Link className="text-link" href={`/rapportage?${query}&controle=open`}>
            Openstaande controles in {monthName(month)} ({submitted.length})
          </Link>
        </p>
      ) : null}
      {pending ? (
        <Link className="button secondary" href={`/rapportage?${query}`}>
          Naar maandtotalen
        </Link>
      ) : null}
      {rows.length ? (
        <>
          {!pending && location ? (
            <>
              <TotalsCard title={`Maandtotalen · ${location.name}`} totals={summarize(rows)} />
              <div className="button-row report-exports">
                <a className="button secondary" href={`/rapportage/export?${query}`}>
                  Exporteren naar Excel ↓
                </a>
                <a
                  className="button secondary"
                  href={`/kassa-afslag/maand-pdf?${query}&status=reviewed`}
                  download
                >
                  Maand downloaden (PDF's) ↓
                </a>
              </div>
            </>
          ) : null}
          <section className="panel report-days">
            <h2>Per dag</h2>
            <div className="report-table-wrap">
              <table className="report-table">
                <thead>
                  <tr>
                    <th>Datum</th>
                    <th>Vestiging</th>
                    <th>Medewerker</th>
                    <th>Omzet</th>
                    <th>Fooi</th>
                    <th>Tekort</th>
                    <th>Status</th>
                    <th>
                      <span className="visually-hidden">PDF</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <Link
                          className="text-link"
                          href={`/kassa-afslag/${row.id}`}
                        >
                          {dayLabel(row.work_date)}
                        </Link>
                      </td>
                      <td>{row.location_name}</td>
                      <td>{row.employee_name}</td>
                      <td className="num">{euro(row.turnover_cents)}</td>
                      <td className={`num ${tipOf(row) ? resultTone(-1) : ""}`}>
                        {tipOf(row) ? euro(tipOf(row)) : "—"}
                      </td>
                      <td
                        className={`num ${shortageOf(row) ? resultTone(1) : ""}`}
                      >
                        {shortageOf(row) ? euro(shortageOf(row)) : "—"}
                      </td>
                      <td>
                        <span className={`badge closing-status ${row.status}`}>
                          {row.status === "reviewed"
                            ? "Gecontroleerd"
                            : "Ingediend"}
                        </span>
                      </td>
                      <td>
                        <a
                          className="pdf-link"
                          href={`/kassa-afslag/${row.id}/pdf`}
                          download
                          aria-label={`PDF van ${row.location_name}, ${dayLabel(row.work_date)}`}
                        >
                          PDF
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : (
        <section className="panel cash-empty">
          <h2>{pending ? "Geen afslagen die wachten op controle" : "Geen gecontroleerde afslagen"} in {monthName(month)}.</h2>
          <p>Kies een andere maand of vestiging.</p>
        </section>
      )}
      <PageReady />
    </>
  );
}
