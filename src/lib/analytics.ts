import { addDays, dayIn, daysBetween, hourIn, monthName, shortDay, weekday } from "./dates";
import { round2 } from "./money";
import type { Booking } from "./types";

export type StayFact = Pick<Booking, "id" | "roomId" | "status" | "checkIn" | "checkOut" | "nights" | "rate" | "segment" | "mealPlan" | "paymentMode" | "bookedAt" | "complimentary" | "checkedInAt">;
export type Mode = "Monthly" | "Weekly" | "Daily";
export type FilterBy = "Checkout Date" | "Checkin Date" | "Booking Date";
type Facts = { rooms: number; stays: StayFact[]; bookings: StayFact[] };
type Range = { from: string; to: string; mode: Mode; by: FilterBy; timeZone: string };

export const MAX_DAYS: Record<Mode, number> = { Monthly: 1830, Weekly: 750, Daily: 100 };

/** Weeks start on Monday. */
export function periods({ from, to, mode }: Pick<Range, "from" | "to" | "mode">) {
  const out: { key: string; label: string; days: number }[] = [], years = from.slice(0, 4) !== to.slice(0, 4);
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const key = keyOf(d, mode), last = out.at(-1);
    if (last?.key === key) last.days++;
    else out.push({ key, days: 1, label: mode === "Monthly" ? monthName(+d.slice(5, 7) - 1) + (years ? ` ${d.slice(2, 4)}` : "") : shortDay(d) });
  }
  return out;
}
const keyOf = (d: string, mode: Mode) =>
  mode === "Monthly" ? d.slice(0, 7) : mode === "Daily" ? d : addDays(d, -((weekday(d) + 6) % 7));

/** The nights a booking really used: an early check-out frees the later nights. */
const nightsOf = (b: StayFact) => Array.from({ length: Math.max(0, daysBetween(b.checkIn, b.checkOut)) }, (_, i) => addDays(b.checkIn, i));
/** True the first time. One room is one sold night, also when a guest left late and the next booking had already begun. */
const firstIn = () => { const seen = new Set<string>(); return (b: StayFact, d: string) => { const k = `${b.roomId} ${d}`, first = !seen.has(k); seen.add(k); return first; }; };
const filterDay = (b: StayFact, r: Range) =>
  r.by === "Checkout Date" ? b.checkOut : r.by === "Checkin Date" ? b.checkIn : dayIn(r.timeZone, b.bookedAt);
const real = (b: StayFact) => b.status !== "Cancelled" && b.status !== "No Show";

export function performance(f: Facts, r: Range) {
  const ps = periods(r), at = new Map(ps.map((p, i) => [p.key, i])), zero = () => ps.map(() => 0);
  const sold = zero(), income = zero(), payingNights = zero(), sales = zero(), nights = zero(), segments = new Map<string, { sales: number[]; nights: number[] }>();
  const first = firstIn();
  for (const b of f.stays) for (const d of nightsOf(b)) {
    if (d < r.from || d > r.to) continue;
    const i = at.get(keyOf(d, r.mode))!;
    if (first(b, d)) sold[i]++;
    if (!b.complimentary) { income[i] += b.rate; payingNights[i]++; }
  }
  for (const b of f.bookings.filter(real)) {
    const i = at.get(keyOf(filterDay(b, r), r.mode));
    if (i === undefined) continue;
    const s = segments.get(b.segment) ?? { sales: zero(), nights: zero() };
    segments.set(b.segment, s);
    for (const [list, v] of [[sales, b.rate * b.nights], [nights, b.nights], [s.sales, b.rate * b.nights], [s.nights, b.nights]] as const) list[i] = round2(list[i] + v);
  }
  const open = ps.map((p) => p.days * f.rooms);
  return {
    labels: ps.map((p) => p.label), sales, nights,
    occupancy: sold.map((n, i) => (open[i] ? round2((n / open[i]) * 100) : 0)),
    arr: income.map((v, i) => (payingNights[i] ? round2(v / payingNights[i]) : 0)),
    revpar: income.map((v, i) => (open[i] ? round2(v / open[i]) : 0)),
    segments: [...segments].map(([name, s]) => ({ name, ...s })),
  };
}

const share = (values: string[], groups: readonly string[]) => groups.map((g) => (values.length ? round2((values.filter((v) => v === g).length / values.length) * 100) : 0));
const LEAD: [string, number][] = [["0", 0], ["1", 1], ["2-10", 10], ["11-30", 30], ["31-60", 60], ["61-90", 90], ["90+", Infinity]];

export function trends(f: Facts, r: Range, lists: { mealPlans: readonly string[]; paymentModes: readonly string[] }) {
  const kept = f.bookings.filter(real), bookedOn = (b: StayFact) => dayIn(r.timeZone, b.bookedAt), chart = (labels: string[], values: string[]) => ({ labels, values: share(values, labels) });
  const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], dow = (d: string) => (weekday(d) + 6) % 7;
  const open = days.map(() => 0), sold = days.map(() => 0);
  for (let d = r.from; d <= r.to; d = addDays(d, 1)) open[dow(d)] += f.rooms;
  const first = firstIn();
  for (const b of f.stays) for (const d of nightsOf(b)) if (d >= r.from && d <= r.to && first(b, d)) sold[dow(d)]++;
  const lastMinute = kept.filter((b) => bookedOn(b) >= b.checkIn), hours = Array.from({ length: 12 }, (_, i) => String(i * 2));
  // one walk over the bookings, not one for every month
  const made = new Map<string, number>(), lost = new Map<string, number>(), more = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1);
  for (const b of f.bookings) { const k = filterDay(b, r).slice(0, 7); more(made, k); if (b.status === "Cancelled") more(lost, k); }
  const months = periods({ ...r, mode: "Monthly" });
  // the chart has room for 15 rates: the ones used most
  const paid = kept.filter((b) => !b.complimentary).map((b) => b.rate), used = new Map<number, number>();
  for (const v of paid) used.set(v, (used.get(v) ?? 0) + 1);
  const rates = [...used].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 15).map(([v]) => v).sort((a, b) => a - b);
  return {
    lead: chart(LEAD.map((l) => l[0]), kept.map((b) => LEAD.find((l) => Math.max(0, daysBetween(bookedOn(b), b.checkIn)) <= l[1])![0])),
    stay: chart(["1", "2", "3", "4", "5", "6", "7+"], kept.map((b) => (b.nights >= 7 ? "7+" : String(b.nights)))),
    weekday: { labels: days, occupancy: sold.map((n, i) => (open[i] ? round2((n / open[i]) * 100) : 0)), bookings: share(kept.map((b) => days[dow(b.checkIn)]), days) },
    lastMinute: chart(hours, lastMinute.map((b) => String(Math.floor(hourIn(r.timeZone, b.bookedAt) / 2) * 2))),
    cancelled: { labels: months.map((m) => m.label), values: months.map((m) => (made.has(m.key) ? round2(((lost.get(m.key) ?? 0) / made.get(m.key)!) * 100) : 0)) },
    rates: chart(rates.map(String), paid.map(String)),
    meal: chart([...lists.mealPlans], kept.map((b) => b.mealPlan)),
    mode: chart([...lists.paymentModes], kept.map((b) => b.paymentMode)),
  };
}
