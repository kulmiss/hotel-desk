import type { Metadata } from "next";
import { requireHotel } from "@/server/session";
import { calendar, today } from "@/server/services/bookings";
import { addDays, isDay } from "@/lib/dates";
import { StayView } from "./StayView";

export const metadata: Metadata = { title: "Stay View" };

export default async function StayViewPage({ params, searchParams }: PageProps<"/h/[hotel]/stay-view">) {
  const ctx = await requireHotel((await params).hotel, "Stay View"), q = await searchParams, now = today(ctx);
  const start = isDay(q.date) ? q.date : now, days = q.days === "15" ? 15 : 7;
  // today is always included, for the counts at the top
  const last = addDays(start, days), data = await calendar(ctx, start < now ? start : now, last > now ? last : now);
  return <StayView start={start} days={days} today={now} types={[...data.types]} bookings={[...data.bookings]} maintenance={[...data.maintenance]} />;
}
