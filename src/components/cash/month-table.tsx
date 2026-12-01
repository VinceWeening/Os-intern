import Link from "next/link";
import { euro } from "@/lib/cash/model";
import { dayLabel } from "@/lib/cash/month";
import { resultTone } from "./cash-sheet";

export type MonthRow = {
  id: string;
  location_id: string;
  work_date: string;
  employee_name: string;
  status: "draft" | "submitted" | "reviewed";
  result_cents: number | null;
};
const STATUS: Record<MonthRow["status"], string> = {
  draft: "Concept",
  submitted: "Ingediend",
  reviewed: "Gecontroleerd",
};
function resultText(result: number | null) {
  if (result === null) return "Nog niet compleet";
  if (result < 0) return `Fooi ${euro(-result)}`;
  if (result > 0) return `Tekort ${euro(result)}`;
  return "Sluitend";
}

// One row per day, one column per location: the closing(s) of that day with
// status, outcome and a direct PDF download.
export function MonthTable({
  days,
  columns,
  rows,
  today,
  backups,
}: {
  days: string[];
  columns: { id: string; name: string }[];
  rows: MonthRow[];
  today: string;
  backups: Map<string, "sent" | "failed">;
}) {
  return (
    <table className="month-table">
      <thead>
        <tr>
          <th scope="col">Dag</th>
          {columns.map((location) => (
            <th scope="col" key={location.id}>
              {location.name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {days.map((day) => (
          <tr key={day} className={day === today ? "is-today" : undefined}>
            <th scope="row">
              {dayLabel(day)}
              {day === today ? <small>vandaag</small> : null}
            </th>
            {columns.map((location) => {
              const items = rows.filter(
                (row) => row.work_date === day && row.location_id === location.id,
              );
              return (
                <td key={location.id} data-label={location.name}>
                  {items.length ? (
                    items.map((item) => (
                      <div className="day-closing" key={item.id}>
                        <Link href={`/kassa-afslag/${item.id}`} className="day-closing-main">
                          <span className={`badge closing-status ${item.status}`}>
                            {STATUS[item.status]}
                          </span>
                          <strong className={resultTone(item.result_cents)}>
                            {resultText(item.result_cents)}
                          </strong>
                          <small>
                            {item.employee_name}
                            {backups.get(item.id) === "sent"
                              ? " · backup gemaild"
                              : backups.get(item.id) === "failed"
                                ? " · backup mislukt"
                                : ""}
                          </small>
                        </Link>
                        {item.status !== "draft" ? (
                          <a
                            className="pdf-link"
                            href={`/kassa-afslag/${item.id}/pdf`}
                            download
                            aria-label={`PDF van ${location.name}, ${dayLabel(day)}`}
                          >
                            PDF
                          </a>
                        ) : null}
                      </div>
                    ))
                  ) : (
                    <span className="day-empty">
                      {day === today ? "Nog niet afgesloten" : "Geen afslag"}
                    </span>
                  )}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
