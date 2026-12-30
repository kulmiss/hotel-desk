import { inHotel, type HotelContext } from "../tenant";
import { roomTypes, maintenanceBetween } from "./rooms";
import { dateFilter, startOf, today, type DateFilter } from "./bookings";
import { addDays } from "@/lib/dates";
import { countRooms } from "@/lib/occupancy";
import { maintenanceOn, stayOn } from "@/lib/occupancy";
import { lookOf, type Booking, type LogRow, type Maintenance, type Payment } from "@/lib/types";
import { round2, sum } from "@/lib/money";
import type { StayFact } from "@/lib/analytics";

export const REPORTS = {
  "Front Office": ["Arrival Report", "Departure Report", "Room Status Report", "Night Audit Report", "Police Enquiry Report",
    "Complimentary Rooms", "Out of Order Room Report", "No Show Report", "Maintenance Report"],
  Accounting: ["Income Report"],
} as const;
export type ReportKind = (typeof REPORTS)[keyof typeof REPORTS][number];
export const REPORT_KINDS = Object.values(REPORTS).flat() as ReportKind[];
export type RoomStatusRow = { id: string; roomNo: number; roomType: string; status: string; guestName: string };
export type ReportData =
  | { shape: "bookings"; rows: Booking[] } | { shape: "maintenance"; rows: Maintenance[] }
  | { shape: "rooms"; rows: RoomStatusRow[] } | { shape: "income"; rows: Payment[] };

export const report = (ctx: HotelContext, i: { kind: ReportKind; from: string; to: string; status: string; q: string }): Promise<ReportData> => inHotel(ctx, async (tx) => {
  const { kind, from, to } = i, q = i.q.trim().toLowerCase(), has = (n: string) => !q || n.toLowerCase().includes(q);
  if (kind === "Out of Order Room Report" || kind === "Maintenance Report") return { shape: "maintenance", rows: await maintenanceBetween(tx, from, to) };
  if (kind === "Income Report") {
    const rows = await tx<Payment[]>`select p.*, coalesce(g.name, payer) as payer from payments p left join bookings b on b.id = p.booking_id left join guests g on g.id = b.guest_id
      where paid_at >= ${startOf(tx, ctx, from)} and paid_at < ${startOf(tx, ctx, addDays(to, 1))} order by paid_at, receipt_no`;
    return { shape: "income", rows: rows.filter((r) => has(r.payer)) };
  }
  if (kind === "Room Status Report") {
    const now = today(ctx), types = await roomTypes(tx), maintenance = await maintenanceBetween(tx, from, from);
    const bookings = await tx<Booking[]>`select * from booking_rows where status in ('Assigned', 'Checked in', 'Checked out') and check_in <= ${from}
      and (check_out > ${from} or status = 'Checked in')`;
    const rows = types.flatMap((t) => t.rooms.map((r) => {
      const b = stayOn(bookings, r.id, from, now), look = b?.status === "Checked in" ? lookOf(b, from) : maintenanceOn(maintenance, r.id, from) ? "Maintenance" : b ? b.status : "Available";
      return { id: r.id, roomNo: r.number, roomType: t.name, status: look, guestName: b?.guestName ?? "" };
    }));
    return { shape: "rooms", rows: rows.filter((r) => has(r.guestName) && (i.status === "All" || r.status === i.status || (i.status === "Checked in" && ["Checking out", "Complimentary"].includes(r.status)))) };
  }
  const real = tx`status not in ('Cancelled', 'No Show')`, touches = tx`check_in <= ${to} and check_out >= ${from}`;
  // a guest who is late to leave is in the hotel until today
  const late = today(ctx) >= from ? tx`status = 'Checked in' and check_in <= ${to}` : tx`false`;
  // and still has to leave today
  const due = today(ctx) >= from && today(ctx) <= to ? tx`status = 'Checked in' and check_out < ${from}` : tx`false`;
  const where = {
    "Arrival Report": tx`check_in between ${from} and ${to} and ${real}`,
    "Departure Report": tx`((check_out between ${from} and ${to} and ${real}) or (${due}))`,
    // someone who came and left on the same day did not stay the night
    "Night Audit Report": tx`((status in ('Checked in', 'Checked out') and check_in <= ${to} and check_out > greatest(check_in, ${from}::date)) or (${late}))`,
    "Police Enquiry Report": tx`((status in ('Checked in', 'Checked out') and ${touches}) or (${late}))`,
    "Complimentary Rooms": tx`complimentary and ((${real} and ${touches}) or (${late}))`,
    "No Show Report": tx`status = 'No Show' and ${touches}`,
  }[kind];
  const rows = await tx<Booking[]>`select * from booking_rows where ${where} ${i.status === "All" ? tx`` : tx`and status = ${i.status}`} order by check_in, room_no, ref`;
  return { shape: "bookings", rows: rows.filter((r) => has(r.guestName)) };
});

export const listLogs = (ctx: HotelContext, i: { from: string; to: string; roomType: string; room: number | null; folio: string; ref: string; actions: string[] }) => inHotel(ctx, (tx) => tx<LogRow[]>`
  select id, at, action, details, changed_by, booking_id, booking_ref, guest_name, folio_no, room_no from activity_logs
  where at >= ${startOf(tx, ctx, i.from)} and at < ${startOf(tx, ctx, addDays(i.to, 1))}
    ${i.room ? tx`and room_no = ${i.room}` : tx``}
    ${i.roomType !== "All" ? tx`and room_no in (select r.number from rooms r join room_types t on t.id = r.room_type_id where t.name = ${i.roomType})` : tx``}
    ${i.folio.trim() ? tx`and strpos(lower(folio_no), ${i.folio.trim().toLowerCase()}) > 0` : tx``}
    ${i.ref.trim() ? tx`and strpos(lower(booking_ref), ${i.ref.trim().toLowerCase()}) > 0` : tx``}
    ${i.actions.length ? tx`and action = any(${i.actions})` : tx``}
  order by at desc, id desc limit 5000`);
export const bookingLogs = (ctx: HotelContext, bookingId: string) => inHotel(ctx, (tx) => tx<LogRow[]>`
  select id, at, action, details, changed_by, booking_id, booking_ref, guest_name, folio_no, room_no from activity_logs
  where booking_id = ${bookingId} order by at desc, id desc`);

export type StaffRow = { id: string; name: string; username: string; phone: string; role: string; status: string };
export const listStaff = (ctx: HotelContext) => inHotel(ctx, async (tx) => ({
  staff: await tx<StaffRow[]>`select u.id, u.name, u.username, u.phone, u.status, r.name as role from users u join roles r on r.id = u.role_id order by u.name, u.username`,
  roles: await tx<{ id: string; name: string; description: string; permissions: HotelContext["permissions"]; staff: number }[]>`
    select r.id, r.name, r.description, r.permissions, (select count(*)::int from users u where u.role_id = r.id) as staff from roles r order by r.created_at, r.name`,
}));

export const dashboard = (ctx: HotelContext) => inHotel(ctx, async (tx) => {
  const now = today(ctx), year = now.slice(0, 4), types = await roomTypes(tx), maintenance = await maintenanceBetween(tx, now, now);
  const bookings = await tx<Booking[]>`select * from booking_rows where (status = 'Checked in') or (check_in = ${now} and status in ('Assigned', 'Unassigned'))
    or (check_out = ${now} and status = 'Checked out') or (status = 'Assigned' and check_in <= ${now} and check_out > ${now})`;
  const inHouse = bookings.filter((b) => b.status === "Checked in"), paying = inHouse.filter((b) => !b.complimentary);
  const arrivals = bookings.filter((b) => b.checkIn === now);
  const leaving = bookings.filter((b) => (b.checkOut <= now && b.status === "Checked in") || (b.checkOut === now && b.status === "Checked out"));
  const [{ received }] = await tx<{ received: number }[]>`select coalesce(sum(amount), 0) as received from payments where paid_at >= ${startOf(tx, ctx, now)}`;
  const months = await tx<{ month: number; amount: number }[]>`
    select extract(month from paid_at at time zone ${ctx.hotel.timeZone})::int as month, sum(amount) as amount from payments
    where paid_at >= ${startOf(tx, ctx, `${year}-01-01`)} and paid_at < ${startOf(tx, ctx, `${+year + 1}-01-01`)} group by 1`;
  const ids = types.flatMap((t) => t.rooms.map((r) => r.id)), count = (list: string[]) => countRooms(list, bookings, maintenance, now, now);
  return {
    today: now, year, rooms: ids.length, inHouse: inHouse.length, counts: count(ids),
    adr: paying.length ? round2(sum(paying, (b) => b.rate) / paying.length) : 0,
    arrivals: { total: arrivals.length, done: arrivals.filter((b) => ["Checked in", "Checked out"].includes(b.status)).length },
    departures: { total: leaving.length, done: leaving.filter((b) => b.status === "Checked out").length },
    freeByType: types.map((t) => ({ name: t.name, free: count(t.rooms.map((r) => r.id)).available })),
    received, balance: sum(inHouse, (b) => b.balance),
    revenue: Array.from({ length: 12 }, (_, i) => months.find((m) => m.month === i + 1)?.amount ?? 0),
  };
});

/** The bookings behind the Analytics charts. The arithmetic is in lib/analytics.ts. */
export const analyticsFacts = (ctx: HotelContext, i: { from: string; to: string; by: DateFilter }) => inHotel(ctx, async (tx) => {
  // a guest who is late to leave used the nights until today
  const out = tx`case when status = 'Checked in' then greatest(check_out, ${today(ctx)}::date) else check_out end`;
  const cols = tx`id, room_id, status, check_in, ${out} as check_out, nights, rate, segment, meal_plan, payment_mode, booked_at, complimentary, checked_in_at`;
  const [{ rooms }] = await tx<{ rooms: number }[]>`select count(*)::int as rooms from rooms where active`;
  return {
    rooms,
    // stays that touch the period, for occupancy
    stays: await tx<StayFact[]>`select ${cols} from booking_rows where status in ('Checked in', 'Checked out') and check_in <= ${i.to} and ${out} > ${i.from}`,
    // bookings whose chosen date falls in the period, for everything else
    bookings: await tx<StayFact[]>`select id, room_id, status, check_in, check_out, nights, rate, segment, meal_plan, payment_mode, booked_at, complimentary, checked_in_at from booking_rows where ${dateFilter(tx, ctx, i.by, i.from, i.to)}`,
  };
});
