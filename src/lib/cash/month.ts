import { amsterdamWorkDate } from "@/lib/dates";
import { monthRange } from "./report";

// Months are "YYYY-MM" strings throughout, in Amsterdam time.
export function isMonth(value: string | null | undefined): value is string {
  return Boolean(value && monthRange(value));
}
export function currentMonth(now = new Date()) {
  return amsterdamWorkDate(now).slice(0, 7);
}
function toIndex(month: string) {
  const [year, number] = month.split("-").map(Number);
  return year * 12 + number - 1;
}
function fromIndex(index: number) {
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}
export function shiftMonth(month: string, delta: number) {
  return fromIndex(toIndex(month) + delta);
}

export function recentCashDays(today: string) {
  const day = new Date(`${today}T00:00:00Z`);
  return Array.from({ length: 4 }, (_, offset) => {
    const date = new Date(day);
    date.setUTCDate(date.getUTCDate() - offset);
    return date.toISOString().slice(0, 10);
  });
}

export function reportPeriod(today: string, requested?: string | null) {
  const current = today.slice(0, 7);
  const previous = shiftMonth(current, -1);
  const inGracePeriod = Number(today.slice(8)) <= 3;
  const automatic = !isMonth(requested);
  return {
    current,
    month: automatic ? (inGracePeriod ? previous : current) : requested,
    reminderMonth: automatic && !inGracePeriod ? previous : null,
  };
}

export function selectCashLocation<T extends { id: string }>(
  locations: T[],
  requested: string | undefined,
  preferred: string | null,
) {
  return locations.find((location) => location.id === requested)
    ?? locations.find((location) => location.id === preferred)
    ?? locations[0];
}

// Equal tabs that always include the chosen month. Recent months end at the
// current month; an older month gets a few neighbours on both sides.
export function monthWindow(selected: string, current: string, count = 6): string[] {
  const now = toIndex(current);
  const chosen = toIndex(selected);
  let end = now;
  if (chosen > now) end = chosen;
  else if (now - chosen >= count) end = Math.min(now, chosen + 2);
  return Array.from({ length: count }, (_, i) => fromIndex(end - count + 1 + i));
}

function monthDate(month: string) {
  const [year, number] = month.split("-").map(Number);
  return new Date(Date.UTC(year, number - 1, 15));
}
// "november 2026"
export function monthName(month: string) {
  return monthDate(month).toLocaleDateString("nl-NL", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}
// "nov"
export function monthShort(month: string) {
  return monthDate(month)
    .toLocaleDateString("nl-NL", { month: "short", timeZone: "UTC" })
    .replace(".", "");
}

// Every work date of the month that has started, newest first.
export function daysDescending(month: string, today: string): string[] {
  const range = monthRange(month);
  if (!range || range.from > today) return [];
  const last = range.to < today ? range.to : today;
  const days: string[] = [];
  for (let day = Number(last.slice(8)); day >= 1; day--)
    days.push(`${month}-${String(day).padStart(2, "0")}`);
  return days;
}

// "ma 9 nov"
export function dayLabel(date: string) {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("nl-NL", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}
