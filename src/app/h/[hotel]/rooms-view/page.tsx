import type { Metadata } from "next";
import { requireHotel } from "@/server/session";
import { calendar, today } from "@/server/services/bookings";
import { isDay } from "@/lib/dates";
import { RoomsView } from "./RoomsView";

export const metadata: Metadata = { title: "Rooms View" };

export default async function RoomsViewPage({ params, searchParams }: PageProps<"/h/[hotel]/rooms-view">) {
  const ctx = await requireHotel((await params).hotel, "Rooms View"), q = await searchParams, now = today(ctx), day = isDay(q.date) ? q.date : now;
  const { types, bookings, maintenance } = await calendar(ctx, day, day);
  return <RoomsView day={day} today={now} types={[...types]} bookings={[...bookings]} maintenance={[...maintenance]} />;
}
