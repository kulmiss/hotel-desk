import type { Metadata } from "next";
import { requireHotel } from "@/server/session";
import { FILTERS, listBookings, today, type DateFilter } from "@/server/services/bookings";
import { LiveRefresh } from "@/components/hotel/bits";
import { FilterForm } from "@/components/ui";
import { addDays, isDay } from "@/lib/dates";
import { ReservationHead, ReservationTable, ReservationFiles } from "./ReservationTable";

export const metadata: Metadata = { title: "Reservation" };

export default async function ReservationPage({ params, searchParams }: PageProps<"/h/[hotel]/reservation">) {
  const ctx = await requireHotel((await params).hotel, "Reservation"), q = await searchParams, now = today(ctx);
  const from = isDay(q.from) ? q.from : addDays(now, -6), to = isDay(q.to) ? q.to : now, by = (Object.hasOwn(FILTERS, String(q.by)) ? q.by : "Booking Date") as DateFilter, cancelled = q.cancelled === "1";
  const rows = [...(await listBookings(ctx, { from, to, by, cancelled }))];
  return (
    <>
      {/* a list of many months is too much to load again every minute */}
      {rows.length <= 2000 && <LiveRefresh />}
      <ReservationHead />
      <FilterForm width={140} values={{ from, to, by, cancelled }} fields={[
        { key: "from", label: "From Date:", kind: "date" }, { key: "to", label: "To Date:", kind: "date" }, { key: "by", label: "Filter Options:", kind: "select", options: Object.keys(FILTERS) }, { key: "cancelled", label: "Cancelled bookings", kind: "check" },
      ]}><ReservationFiles rows={rows} /></FilterForm>
      <ReservationTable rows={rows} />
    </>
  );
}
