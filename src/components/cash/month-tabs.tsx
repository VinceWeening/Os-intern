import Link from "next/link";
import {
  monthName,
  monthShort,
  monthWindow,
  shiftMonth,
} from "@/lib/cash/month";

// Month navigation as equally sized tabs (replaces the browser's month field,
// which rendered differently from the controls next to it).
export function MonthTabs({
  basePath,
  month,
  current,
  params = {},
}: {
  basePath: string;
  month: string;
  current: string;
  params?: Record<string, string | undefined>;
}) {
  const href = (target: string) => {
    const query = new URLSearchParams({ maand: target });
    for (const [key, value] of Object.entries(params))
      if (value) query.set(key, value);
    return `${basePath}?${query}`;
  };
  const previous = shiftMonth(month, -1);
  const next = shiftMonth(month, 1);
  return (
    <nav className="month-tabs" aria-label="Kies een maand">
      <Link
        prefetch={false}
        className="month-step"
        href={href(previous)}
        aria-label={`Vorige maand: ${monthName(previous)}`}
      >
        ‹
      </Link>
      <div className="month-tab-list">
        {monthWindow(month, current).map((item) => (
          <Link
            prefetch={false}
            key={item}
            href={href(item)}
            className="month-tab"
            aria-current={item === month ? "page" : undefined}
            aria-label={monthName(item)}
          >
            <span>{monthShort(item)}</span>
            <small>{item.slice(0, 4)}</small>
          </Link>
        ))}
      </div>
      {next <= current ? (
        <Link
          prefetch={false}
          className="month-step"
          href={href(next)}
          aria-label={`Volgende maand: ${monthName(next)}`}
        >
          ›
        </Link>
      ) : (
        <span className="month-step is-disabled" aria-hidden="true">
          ›
        </span>
      )}
    </nav>
  );
}
