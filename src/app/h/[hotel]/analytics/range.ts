import type { HotelContext } from "@/server/tenant";
import { FILTERS, today } from "@/server/services/bookings";
import { MAX_DAYS, type FilterBy, type Mode } from "@/lib/analytics";
import { addDays, daysBetween, isDay } from "@/lib/dates";

export function readRange(ctx: HotelContext, q: Record<string, unknown>) {
  const now = today(ctx), mode = (["Monthly", "Weekly", "Daily"].includes(String(q.mode)) ? q.mode : "Monthly") as Mode, to = isDay(q.to) ? q.to : now;
  const usual = mode === "Monthly" ? `${to.slice(0, 4)}-01-01` : addDays(to, mode === "Weekly" ? -83 : -29);
  let from = isDay(q.from) && q.from <= to ? q.from : usual, cut = false;
  if (daysBetween(from, to) > MAX_DAYS[mode]) { from = addDays(to, -MAX_DAYS[mode]); cut = true; }
  return { mode, from, to, cut, by: (Object.hasOwn(FILTERS, String(q.by)) ? q.by : "Checkout Date") as FilterBy, timeZone: ctx.hotel.timeZone };
}
