import type { Metadata } from "next";
import { requireHotel } from "@/server/session";
import { today } from "@/server/services/bookings";
import { listLogs } from "@/server/services/reports";
import { listRoomTypes } from "@/server/services/rooms";
import { PageHead } from "@/components/PageHead";
import { FilterForm } from "@/components/ui";
import { addDays, isDay } from "@/lib/dates";
import { allRooms } from "@/lib/occupancy";
import { HotelLogs } from "./HotelLogs";

export const metadata: Metadata = { title: "Logs" };
const KINDS = { payments: ["Payment", "Deposit"], ooo: ["Out Of Order"], comp: ["Complimentary"] };

export default async function LogsPage({ params, searchParams }: PageProps<"/h/[hotel]/logs">) {
  const ctx = await requireHotel((await params).hotel, "Logs"), q = await searchParams, now = today(ctx), types = await listRoomTypes(ctx), text = (k: string) => String(q[k] ?? "").replaceAll("\0", "").slice(0, 60);
  const from = isDay(q.from) ? q.from : addDays(now, -1), to = isDay(q.to) ? q.to : now, roomType = types.some((t) => t.name === q.roomType) ? String(q.roomType) : "All", room = /^\d{1,6}$/.test(text("room")) ? +text("room") : null;
  const on = { payments: q.payments === "1", ooo: q.ooo === "1", comp: q.comp === "1" };
  const logs = await listLogs(ctx, { from, to, roomType, room, folio: text("folio"), ref: text("ref"), actions: (Object.keys(KINDS) as (keyof typeof KINDS)[]).flatMap((k) => (on[k] ? KINDS[k] : [])) });
  return (
    <>
      <PageHead title="Logs" />
      <FilterForm values={{ from, to, roomType, room: room ? String(room) : "All", folio: text("folio"), ref: text("ref"), ...on }} fields={[
        { key: "from", label: "From Date:", kind: "date" }, { key: "to", label: "To Date:", kind: "date" }, { key: "roomType", label: "Room Type:", kind: "select", options: ["All", ...types.map((t) => t.name)] },
        { key: "room", label: "Room No:", kind: "select", options: ["All", ...allRooms([...types]).map((r) => String(r.number))] }, { key: "folio", label: "Invoice No:" }, { key: "ref", label: "Booking Id:" },
        { key: "payments", label: "Payments", kind: "check" }, { key: "ooo", label: "Out Of Order", kind: "check" }, { key: "comp", label: "Complimentary", kind: "check" },
      ]} />
      {logs.length >= 5000 && <p className="note">Showing the newest 5,000 lines. Choose fewer days to see the rest.</p>}
      <HotelLogs logs={[...logs]} />
    </>
  );
}
