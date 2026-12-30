import { beforeAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { performance, trends } from "@/lib/analytics";
import { addDays } from "@/lib/dates";
import { countRooms } from "@/lib/occupancy";
import * as bookings from "@/server/services/bookings";
import * as payments from "@/server/services/payments";
import * as reports from "@/server/services/reports";
import * as rooms from "@/server/services/rooms";
import { cash, newHotel, refused, type TestHotel } from "./helpers";

/**
 * A hotel with one booking for every status and every pair of days around today, each in its own room.
 * Every list is compared with a plain sentence about that booking.
 */
type Case = { room: number; status: string; from: number; to: number; free: boolean };
const cases: Case[] = [];
const STATUSES = ["Unassigned", "Assigned", "Checked in", "Checked out", "Cancelled", "No Show"];
for (const status of STATUSES) for (let from = -3; from <= 2; from++) for (let to = from; to <= 3; to++) {
  if (to === from && status !== "Checked out") continue;
  if (["Checked in", "Checked out", "No Show"].includes(status) && from > 0) continue;
  if (status === "Checked out" && to > 0) continue;
  cases.push({ room: 1000 + cases.length, status, from, to, free: cases.length % 3 === 0 });
}
const inside = (c: Case) => c.status === "Checked in", stayed = (c: Case) => inside(c) || c.status === "Checked out", real = (c: Case) => c.status !== "Cancelled" && c.status !== "No Show";
/** The last day the guest is in the hotel. Someone who is late to leave is there today. */
const last = (c: Case) => (inside(c) ? Math.max(c.to, 0) : c.to);
const sleeps = (c: Case, day: number) => c.from <= day && (day < c.to || (inside(c) && day <= 0));
const days = (a: number, z: number) => Array.from({ length: z - a + 1 }, (_, i) => a + i);
const RANGES = [[-2, -1], [-1, -1], [0, 0], [-1, 1], [1, 2]] as const;

let h: TestHotel;
const names = (list: Case[]) => list.map((c) => `G${c.room}`).sort();
beforeAll(async () => {
  h = await newHotel();
  await rooms.saveRoomType(h.ctx, null, { name: "Grid", rate: 100, rooms: `1000-${999 + cases.length}` });
  const type = (await rooms.listRoomTypes(h.ctx)).find((t) => t.name === "Grid")!;
  for (const c of cases) {
    const id = await bookings.createBooking(h.ctx, { ...h.stay(null, 10, 11, { name: `G${c.room}`, rate: c.free ? 0 : 100, complimentary: c.free, pax: 2 }), roomTypeId: type.id });
    const room = ["Assigned", "Checked in", "Checked out"].includes(c.status) ? type.rooms.find((r) => r.number === c.room)!.id : null;
    await db()`update bookings set status = ${c.status}, room_id = ${room}, check_in = ${h.day(c.from)}, check_out = ${h.day(c.to)}, charged_nights = ${c.status === "Checked out" ? Math.max(1, c.to - c.from) : null} where id = ${id}`;
  }
}, 60_000);

const EXPECTED: Partial<Record<reports.ReportKind, (c: Case, a: number, z: number) => boolean>> = {
  "Arrival Report": (c, a, z) => real(c) && c.from >= a && c.from <= z,
  // booked to leave in these days, or late and still has to leave today
  "Departure Report": (c, a, z) => real(c) && ((c.to >= a && c.to <= z) || (inside(c) && c.to < 0 && a <= 0 && z >= 0)),
  "Night Audit Report": (c, a, z) => stayed(c) && days(a, z).some((d) => sleeps(c, d)),
  "Police Enquiry Report": (c, a, z) => stayed(c) && c.from <= z && last(c) >= a,
  "Complimentary Rooms": (c, a, z) => c.free && real(c) && c.from <= z && last(c) >= a,
  "No Show Report": (c, a, z) => c.status === "No Show" && c.from <= z && c.to >= a,
};
describe("every booking is in the right lists", () => {
  for (const [kind, wanted] of Object.entries(EXPECTED)) it(kind, async () => {
    for (const [a, z] of RANGES) {
      const r = await reports.report(h.ctx, { kind: kind as reports.ReportKind, from: h.day(a), to: h.day(z), status: "All", q: "" });
      expect((r.rows as { guestName: string }[]).map((b) => b.guestName).sort(), `${a} to ${z}`).toEqual(names(cases.filter((c) => wanted(c, a, z))));
    }
  });
  const holds = (c: Case, d: number) => (stayed(c) && sleeps(c, d)) || (c.status === "Assigned" && c.from <= d && d < c.to);
  it("Room Status Report", async () => {
    for (const d of [-2, -1, 0, 1]) {
      const all = (status: string) => reports.report(h.ctx, { kind: "Room Status Report", from: h.day(d), to: h.day(d), status, q: "g1" }) as Promise<{ rows: reports.RoomStatusRow[] }>;
      expect((await all("All")).rows.map((r) => r.guestName).sort(), String(d)).toEqual(names(cases.filter((c) => holds(c, d))));
      expect((await all("Assigned")).rows.map((r) => r.guestName).sort()).toEqual(names(cases.filter((c) => c.status === "Assigned" && holds(c, d))));
      expect((await all("Checking out")).rows.map((r) => r.guestName).sort()).toEqual(names(cases.filter((c) => inside(c) && !c.free && holds(c, d) && c.to <= d)));
      // guests who leave today and free rooms are also checked in
      expect((await all("Checked in")).rows.map((r) => r.guestName).sort()).toEqual(names(cases.filter((c) => inside(c) && holds(c, d))));
    }
  });
  it("Stay View and Rooms View", async () => {
    const { types, bookings: list, maintenance } = await bookings.calendar(h.ctx, h.day(-3), h.day(3)), ids = types.flatMap((t) => t.rooms.map((r) => r.id));
    for (const d of days(-3, 3)) {
      const here = cases.filter((c) => holds(c, d)), guests = here.filter(stayed), free = guests.filter((c) => c.free).length;
      expect(countRooms(ids, list, maintenance, h.day(d), h.today), String(d)).toEqual({
        guests: guests.length * 2, complimentary: free, occupied: guests.length - free, assigned: here.length - guests.length, maintenance: 0, available: ids.length - here.length,
      });
    }
    const [a, z] = [-1, 0];
    expect((await bookings.calendar(h.ctx, h.day(a), h.day(z))).bookings.map((b) => b.guestName).sort())
      .toEqual(names(cases.filter((c) => (stayed(c) || c.status === "Assigned") && c.from <= z && (c.to >= a || inside(c)))));
  });
  it("Dashboard", async () => {
    const d = await reports.dashboard(h.ctx), n = (f: (c: Case) => boolean) => cases.filter(f).length;
    expect(d.inHouse).toBe(n(inside));
    expect(d.adr).toBe(100);
    // a guest who came and already left today is not an arrival that is still expected
    expect(d.arrivals).toEqual({ total: n((c) => real(c) && c.from === 0), done: n((c) => stayed(c) && c.from === 0) });
    expect(d.departures).toEqual({ total: n((c) => (inside(c) && c.to <= 0) || (c.status === "Checked out" && c.to === 0)), done: n((c) => c.status === "Checked out" && c.to === 0) });
    expect(d.counts).toMatchObject({ assigned: n((c) => c.status === "Assigned" && holds(c, 0)), complimentary: n((c) => inside(c) && c.free), occupied: n((c) => inside(c) && !c.free) });
  });
  it("Reservation, by each date and with cancelled bookings", async () => {
    for (const [a, z] of RANGES) for (const cancelled of [false, true]) {
      const list = async (by: bookings.DateFilter) => (await bookings.listBookings(h.ctx, { from: h.day(a), to: h.day(z), by, cancelled })).map((b) => b.guestName).sort();
      const kept = cases.filter((c) => (c.status === "Cancelled") === cancelled);
      expect(await list("Checkin Date")).toEqual(names(kept.filter((c) => c.from >= a && c.from <= z)));
      expect(await list("Checkout Date")).toEqual(names(kept.filter((c) => c.to >= a && c.to <= z)));
      expect(await list("Booking Date")).toEqual(a <= 0 && z >= 0 ? names(kept) : []);
    }
  });
  it("Analytics counts each night once", async () => {
    const range = { from: h.day(-3), to: h.day(3), mode: "Daily", by: "Checkin Date", timeZone: h.hotel.timeZone } as const, facts = await reports.analyticsFacts(h.ctx, range), all = facts.rooms;
    // a night is used when the guest slept, or is booked to sleep; tonight is not sure yet for someone who is late to leave
    const used = (c: Case, d: number) => stayed(c) && c.from <= d && d < last(c), near = (n: number) => Math.round(n * 100) / 100, share = (d: number) => near((cases.filter((c) => used(c, d)).length / all) * 100);
    const p = performance(facts, range), t = trends(facts, range, { mealPlans: ["CP"], paymentModes: ["Pay at Hotel"] });
    expect(p.occupancy).toEqual(days(-3, 3).map(share));
    // seven days in a row are every weekday once
    expect([...t.weekday.occupancy].sort()).toEqual(days(-3, 3).map(share).sort());
    expect(performance(await reports.analyticsFacts(h.ctx, { ...range, from: h.day(-1), to: h.day(-1) }), { ...range, from: h.day(-1), to: h.day(-1) }).occupancy).toEqual([share(-1)]);
    const sold = (by: bookings.DateFilter) => reports.analyticsFacts(h.ctx, { ...range, by }).then((f) => performance(f, { ...range, by }).nights.reduce((a, n) => a + n, 0));
    const nights = (list: Case[]) => list.reduce((a, c) => a + Math.max(1, last(c) - c.from), 0);
    for (const by of ["Checkin Date", "Checkout Date", "Booking Date"] as const) expect(await sold(by), by).toBe(nights(cases.filter(real)));
  });
  it("a room that is Out Of Order", async () => {
    const free = (await rooms.listRoomTypes(h.ctx)).flatMap((t) => t.rooms).filter((r) => r.number < 1000), [one, two] = free;
    await rooms.setOutOfOrder(h.ctx, { roomId: one.id, from: h.day(-1), to: h.day(1), reason: "Paint" });
    await rooms.setOutOfOrder(h.ctx, { roomId: two.id, from: h.day(1), to: h.day(2), reason: "" });
    const { types, bookings: list, maintenance } = await bookings.calendar(h.ctx, h.day(-3), h.day(3)), ids = types.flatMap((t) => t.rooms.map((r) => r.id));
    expect(days(-2, 3).map((d) => countRooms(ids, list, maintenance, h.day(d), h.today).maintenance)).toEqual([0, 1, 1, 1, 0, 0]);
    for (const [d, number] of [[0, one.number], [1, two.number]]) {
      const status = await reports.report(h.ctx, { kind: "Room Status Report", from: h.day(d), to: h.day(d), status: "Maintenance", q: "" });
      expect((status.rows as reports.RoomStatusRow[]).map((r) => r.roomNo)).toEqual([number]);
      const list = await reports.report(h.ctx, { kind: "Maintenance Report", from: h.day(d), to: h.day(d), status: "All", q: "" });
      expect((list.rows as { roomNo: number }[]).map((r) => r.roomNo)).toEqual([number]);
    }
  });
  it("the $ button lists only guests who still have to pay", async () => {
    expect((await payments.unpaid(h.ctx)).map((b) => b.guestName).sort()).toEqual(names(cases.filter((c) => !c.free && (stayed(c) || c.status === "Assigned"))));
  });
});

it("money belongs to the hotel's own day, to the last moment", async () => {
  const x = await newHotel(), id = await x.book(101, 0, 1), day = { from: x.today, to: x.today }, yesterday = { from: x.day(-1), to: x.day(-1) };
  const receipts = [await payments.addPayment(x.ctx, id, cash(1)), await payments.addPayment(x.ctx, id, cash(2)), await payments.addPayment(x.ctx, id, cash(4))];
  expect(receipts).toEqual([1, 2, 3]);
  // one millisecond before midnight, at midnight, and at the next midnight
  const midnight = (d: string) => new Date(`${d}T00:00:00+03:00`).getTime();
  for (const [amount, at] of [[1, midnight(x.today) - 1], [2, midnight(x.today)], [4, midnight(addDays(x.today, 1))]] as const) {
    await db()`update payments set paid_at = ${new Date(at)} where hotel_id = ${x.hotel.id} and amount = ${amount}`;
await db()`insert into activity_logs ${db()({ hotelId: x.hotel.id, at: new Date(at), action: "Midnight", details: String(amount), changedBy: "test" })}`;
  }
  const income = async (d: typeof day) => ((await reports.report(x.ctx, { ...d, kind: "Income Report", status: "All", q: "" })).rows as { amount: number }[]).map((p) => p.amount);
  const money = async (d: typeof day) => (await payments.listMoney(x.ctx, { ...d, kind: "All", type: "All" })).map((p) => p.received);
  const logs = async (d: typeof day) => (await reports.listLogs(x.ctx, { ...d, roomType: "All", room: null, folio: "", ref: "", actions: ["Midnight"] })).length;
  for (const list of [income, money]) { expect(await list(day)).toEqual([2]); expect(await list(yesterday)).toEqual([1]); }
  expect([await logs(day), await logs(yesterday)]).toEqual([1, 1]);
  await payments.addDeposit(x.ctx, { name: "Yesterday", date: x.day(-1), type: "Cash", amount: 8, details: "" });
  await payments.addDeposit(x.ctx, { name: "Today", date: x.today, type: "Cash", amount: 16, details: "" });
  expect([await money(day), await money(yesterday)]).toEqual([[16, 2], [1, 8]]);
});

it("Exchange Room offers the rooms that are free for the rest of the stay", async () => {
  const x = await newHotel(), offers = async (id: string) => (await bookings.exchangeOptions(x.ctx, id)).map((r) => r.number);
  // in 101 until tomorrow; 102 is booked for tonight, 103 from tomorrow, and 201 is under repair from tomorrow
  const id = await x.book(101, 0, 1);
  await x.book(102, 0, 1); await x.book(103, 1, 2);
  await rooms.setOutOfOrder(x.ctx, { roomId: x.room(201).id, from: x.day(1), to: x.day(2), reason: "" });
  expect(await offers(id)).toEqual([103, 201]);
  await bookings.checkIn(x.ctx, id);
  expect(await offers(id)).toEqual([103, 201]);
  // late to leave since yesterday: still needs a room for tonight, not longer
  await db()`update bookings set check_in = ${x.day(-2)}, check_out = ${x.day(-1)} where id = ${id}`;
  expect(await offers(id)).toEqual([103, 201]);
  await refused(bookings.exchangeRoom(x.ctx, id, x.room(102).id), "Room 102 is not available");
  await bookings.exchangeRoom(x.ctx, id, x.room(103).id);
  expect(await x.get(id)).toMatchObject({ roomNo: 103, status: "Checked in" });
});

it("rows of the same moment always come in the same order", async () => {
  const x = await newHotel(), all = { from: x.today, to: x.day(1) };
  await bookings.createMany(x.ctx, { kind: "Groups", name: "Team", phone: "", roomTypeId: x.types[0].id, rooms: 3, checkIn: x.today, checkOut: x.day(1) });
  for (const amount of [1, 2, 3]) await payments.addDeposit(x.ctx, { name: "Old", date: x.day(-1), type: "Cash", amount, details: "" });
  const lists = async () => [
    (await bookings.listBookings(x.ctx, { ...all, by: "Booking Date", cancelled: false })).map((b) => b.ref),
    (await bookings.calendar(x.ctx, all.from, all.to)).bookings.map((b) => b.ref),
    (await payments.listMoney(x.ctx, { from: x.day(-1), to: x.day(-1), kind: "All", type: "All" })).map((p) => p.received),
  ];
  const before = await lists();
  expect(before[0]).toEqual(["HD-00003", "HD-00002", "HD-00001"]);
  expect(before[2]).toEqual([3, 2, 1]);
  // a changed row moves inside the database, but not on the screen
  await db()`update bookings set special_request = 'x' where hotel_id = ${x.hotel.id} and ref = 'HD-00001'`;
  await db()`update payments set comments = 'x' where hotel_id = ${x.hotel.id} and amount = 1`;
  await db()`update bookings set special_request = 'y' where hotel_id = ${x.hotel.id} and ref = 'HD-00002'`;
  expect(await lists()).toEqual(before);
});
