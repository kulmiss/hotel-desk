import { db } from "@/server/db";
import { describe, expect, it, vi } from "vitest";
import { performance, trends } from "@/lib/analytics";
import * as admin from "@/server/services/superadmin";
import * as auth from "@/server/services/auth";
import * as bookings from "@/server/services/bookings";
import * as guests from "@/server/services/guests";
import * as payments from "@/server/services/payments";
import * as reports from "@/server/services/reports";
import * as rooms from "@/server/services/rooms";
import { cash, newHotel, PASSWORD, refused, type TestHotel } from "./helpers";

// Bugs that were found by hand once. Each test keeps one of them from coming back.
const jar = vi.hoisted(() => ({ token: "" }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ refresh: () => {} }));
vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("redirect"); }, notFound: () => { throw new Error("not found"); } }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => (jar.token ? { value: jar.token } : undefined) }) }));
const actions = await import("@/actions/hotel");

/** A guest who should have left yesterday and is still in the room. */
async function lateGuest(h: TestHotel, room = 101, name = "Late Guest") {
  const id = await h.book(room, -2, 1, { name });
  await bookings.checkIn(h.ctx, id);
  await bookings.editBooking(h.ctx, id, h.stay(room, -2, -1, { name }));
  return id;
}
const all = { status: "All", q: "" };
const names = (r: reports.ReportData) => r.rows.map((x) => ("guestName" in x ? x.guestName : "")).filter(Boolean);

describe("reports", () => {
  it("a guest who is late to leave is still in the police and night audit reports", async () => {
    const h = await newHotel();
    await lateGuest(h);
    for (const kind of ["Police Enquiry Report", "Night Audit Report"] as const) {
      expect(names(await reports.report(h.ctx, { kind, from: h.today, to: h.today, ...all })), kind).toEqual(["Late Guest"]);
      expect(names(await reports.report(h.ctx, { kind, from: h.day(1), to: h.day(1), ...all })), kind).toEqual([]);
    }
  });
  it("Room Status: Checked in also finds guests who leave today and free stays", async () => {
    const h = await newHotel();
    await lateGuest(h);
    await bookings.checkIn(h.ctx, await h.book(102, 0, 1, { name: "Free Guest", complimentary: true, rate: 0 }));
    const rows = await reports.report(h.ctx, { kind: "Room Status Report", from: h.today, to: h.today, status: "Checked in", q: "" });
    expect(names(rows)).toEqual(["Late Guest", "Free Guest"]);
  });
  it("Room Status on a past day shows who was there", async () => {
    const h = await newHotel(), id = await h.book(101, -3, 1, { name: "Past Guest" });
    await bookings.checkIn(h.ctx, id);
    await bookings.checkOut(h.ctx, id, cash(4000));
    const on = async (day: number) => names(await reports.report(h.ctx, { kind: "Room Status Report", from: h.day(day), to: h.day(day), ...all }));
    expect(await on(-1)).toEqual(["Past Guest"]);
    expect(await on(0)).toEqual([]);
  });
});

describe("rooms", () => {
  it("a guest can move to a room that was repaired before today", async () => {
    const h = await newHotel(), id = await h.book(101, -3, 2);
    await bookings.checkIn(h.ctx, id);
    await rooms.setOutOfOrder(h.ctx, { roomId: h.room(102).id, from: h.day(-3), to: h.day(-1), reason: "Paint" });
    expect((await bookings.exchangeOptions(h.ctx, id)).map((r) => r.number)).toContain(102);
    await bookings.exchangeRoom(h.ctx, id, h.room(102).id);
    // and can stay longer there
    await bookings.editBooking(h.ctx, id, h.stay(102, -3, 3));
    expect(await h.get(id)).toMatchObject({ roomNo: 102, nights: 6 });
  });
  it("a booking for past days cannot share nights with a guest who already left", async () => {
    const h = await newHotel(), id = await h.book(101, -3, 0);
    await h.book(102, 0, 1);
    await bookings.editBooking(h.ctx, id, h.stay(101, -3, 1));
    await bookings.checkIn(h.ctx, id);
    await bookings.checkOut(h.ctx, id, cash(4000));
    await refused(h.book(101, -2, 1), "Room 101 is not available");
    await h.book(101, 0, 1);
  });
});

describe("money", () => {
  it("a discount never grows bigger than the bill, so later services are charged", async () => {
    const h = await newHotel(), id = await h.book(101, 0, 2);
    await bookings.checkIn(h.ctx, id);
    await bookings.setDiscount(h.ctx, id, { value: 1500, type: "Amount" });
    await bookings.editBooking(h.ctx, id, h.stay(101, 0, 1));
    expect(await h.get(id)).toMatchObject({ discount: 1000, total: 0 });
    await bookings.addService(h.ctx, id, { name: "Laundry", qty: 1, amount: 300 });
    expect((await h.get(id)).balance).toBe(300);
  });
  it("an empty rate is refused, not saved as a free stay", async () => {
    const h = await newHotel();
    jar.token = (await auth.signIn(h.username, PASSWORD, false)).token;
    const stay = h.stay(101, 0, 1);
    for (const rate of ["", " ", null]) expect(await actions.createBookingAction(h.hotel.slug, { ...stay, rate } as never), `${rate}`).toMatchObject({ ok: false, error: "Enter a rate" });
    expect((await actions.createBookingAction(h.hotel.slug, { ...stay, rate: "0" } as never)).ok).toBe(true);
    expect(await actions.addPaymentAction(h.hotel.slug, { id: h.hotel.id, payment: { ...cash(1), amount: "" } } as never)).toMatchObject({ ok: false, error: "Enter an amount" });
  });
});

it("a guest who arrives after midnight can check in for the night that already started", async () => {
  const h = await newHotel(), id = await h.book(101, -1, 0);
  await bookings.checkIn(h.ctx, id);
  expect(await h.get(id)).toMatchObject({ status: "Checked in", nights: 1, total: 1000 });
});

it("an old edit window cannot undo what another person changed", async () => {
  const h = await newHotel(), id = await h.book(101, 0, 1), { checkIn, checkOut, roomTypeId, roomId, rate } = await h.get(id);
  const seen = { checkIn, checkOut, roomTypeId, roomId, rate };
  await bookings.editBooking(h.ctx, id, h.stay(101, 0, 3), seen);
  await refused(bookings.editBooking(h.ctx, id, h.stay(101, 0, 1, { phone: "0911" }), seen), "Someone else changed this booking");
  expect((await h.get(id)).nights).toBe(3);
  // moving a guest who is in the hotel does not disturb the window: the room is kept anyway
  await bookings.checkIn(h.ctx, id);
  const now = { ...seen, checkOut: h.day(3) };
  await bookings.exchangeRoom(h.ctx, id, h.room(102).id);
  await bookings.editBooking(h.ctx, id, h.stay(101, 0, 4), now);
  expect(await h.get(id)).toMatchObject({ roomNo: 102, nights: 4 });
});

it("two people editing the same booking keep each other's changes", async () => {
  const h = await newHotel(), id = await h.book(101, 0, 2, { name: "Sara Two" }), first = await bookings.bookingDetail(h.ctx, id);
  const { pax, mealPlan, segment, paymentMode, billTo, specialRequest } = first.booking, guest = bookings.blankGuest("Sara Two");
  const was = { pax, mealPlan, segment, paymentMode, billTo, specialRequest, guest, extraGuests: [] }, base = { ...h.stay(101, 0, 2), ...was };
  await bookings.editBooking(h.ctx, id, { ...base, specialRequest: "Baby bed", guest: { ...guest, phone: "0911" }, extraGuests: [{ name: "Omar", idNumber: "" }] }, undefined, was);
  await bookings.editBooking(h.ctx, id, { ...base, pax: 3, guest: { ...guest, email: "s@x.et" } }, undefined, was);
  const d = await bookings.bookingDetail(h.ctx, id);
  expect(d.booking).toMatchObject({ pax: 3, specialRequest: "Baby bed", phone: "0911", email: "s@x.et" });
  expect(d.extraGuests).toHaveLength(1);
  await guests.saveGuest(h.ctx, d.guest.id, { country: "Ethiopia" });
  expect((await bookings.bookingDetail(h.ctx, id)).guest).toMatchObject({ name: "Sara Two", phone: "0911", country: "Ethiopia" });
});

it("an old Room Type window cannot remove a room that someone else added", async () => {
  const h = await newHotel(), t = h.types.find((x) => x.name === "Single")!, seen = { name: "Single", rate: 1000, rooms: "101-103" };
  await rooms.saveRoomType(h.ctx, t.id, { name: "Single", rate: 1000, rooms: "101-104" }, seen);
  await refused(rooms.saveRoomType(h.ctx, t.id, { name: "Single", rate: 1100, rooms: "101-103" }, seen), "Someone else changed this Room Type");
  await rooms.saveRoomType(h.ctx, t.id, { name: "Single", rate: 1100, rooms: "101-103" }, { ...seen, rooms: "101-104" });
});

describe("leaving late", () => {
  it("the late nights are shown as used, and nobody else gets them", async () => {
    const h = await newHotel(), id = await h.book(101, -3, 1, { name: "Late Guest" });
    await bookings.checkIn(h.ctx, id);
    await bookings.editBooking(h.ctx, id, h.stay(101, -3, -2, { name: "Late Guest" }));
    expect(names(await reports.report(h.ctx, { kind: "Room Status Report", from: h.day(-1), to: h.day(-1), ...all }))).toEqual(["Late Guest"]);
    const range = { from: h.day(-3), to: h.today, mode: "Daily", by: "Checkin Date", timeZone: h.hotel.timeZone } as const;
    expect(performance(await reports.analyticsFacts(h.ctx, range), range).occupancy).toEqual([25, 25, 25, 0]);
    await refused(h.book(101, -1, 1), "Room 101 is not available");
    // the room can be booked for tonight, but a group gets the empty rooms first
    await bookings.createMany(h.ctx, { kind: "Groups", name: "Tour", phone: "", roomTypeId: h.types[0].id, rooms: 2, checkIn: h.today, checkOut: h.day(1) });
    const group = await bookings.listBookings(h.ctx, { from: h.today, to: h.today, by: "Checkin Date", cancelled: false });
    expect(group.map((b) => b.roomNo).sort()).toEqual([102, 103]);
    await h.book(101, 0, 1);
  });
  it("every extra night is on the bill, and must be paid at check-out", async () => {
    const h = await newHotel(), id = await lateGuest(h);
    // booked one night, used two
    expect(await h.get(id)).toMatchObject({ nights: 2, total: 2000, balance: 2000 });
    expect((await reports.dashboard(h.ctx)).balance).toBe(2000);
    await refused(bookings.checkOut(h.ctx, id, cash(1000)), "Pay the full balance");
    await bookings.checkOut(h.ctx, id, cash(2000));
    expect(await h.get(id)).toMatchObject({ status: "Checked out", checkOut: h.today, nights: 2, total: 2000, balance: 0 });
    await h.book(101, 0, 1);
  });
  it("leaving on the Check-Out Date, or not arriving, costs nothing extra", async () => {
    const h = await newHotel(), id = await h.book(101, -2, 1), waiting = await h.book(102, -3, -2);
    await bookings.checkIn(h.ctx, id);
    await bookings.editBooking(h.ctx, id, h.stay(101, -2, 0));
    expect(await h.get(id)).toMatchObject({ nights: 2, total: 2000 });
    expect(await h.get(waiting)).toMatchObject({ nights: 1, total: 1000 });
  });
  it("a longer stay replaces the late nights, and a free stay stays free", async () => {
    const h = await newHotel(), id = await lateGuest(h);
    await bookings.editBooking(h.ctx, id, h.stay(101, -2, 1, { name: "Late Guest", rate: 0 }));
    expect(await h.get(id)).toMatchObject({ nights: 3, total: 0 });
  });
});

describe("guests", () => {
  it("the same name and phone with another ID number is another person", async () => {
    const h = await newHotel(), person = (idNumber: string) => ({ ...bookings.blankGuest("Abel Test", "0900555140"), idNumber });
    const a = await h.book(101, 0, 1, { guest: person("A1") }), b = await h.book(102, 0, 1, { guest: person("B2") }), c = await h.book(103, 0, 1, { guest: person("") });
    expect((await h.get(a)).idNumber).toBe("A1");
    expect((await h.get(b)).idNumber).toBe("B2");
    expect((await h.get(c)).guestId).toBe((await h.get(a)).guestId);
  });
  it("merging copies keeps VIP", async () => {
    const h = await newHotel(), row = bookings.blankGuest("Vip Twice", "0900555141");
    await h.book(101, 0, 1, { guest: row });
    const [first] = await guests.listGuests(h.ctx, "vip twice");
    await guests.saveGuest(h.ctx, first.id, { name: "Other" });
    await h.book(102, 0, 1, { guest: { ...row, vip: true } });
    await guests.saveGuest(h.ctx, first.id, { name: "Vip Twice" });
    expect(await guests.removeDuplicates(h.ctx)).toBe(1);
    expect(await guests.listGuests(h.ctx, "vip twice")).toMatchObject([{ vip: true, stays: 2 }]);
  });
});

it("one room is never two sold rooms in one night", async () => {
  const h = await newHotel(), first = await h.book(101, -3, -1), second = await h.book(101, -1, 1);
  await bookings.checkIn(h.ctx, first).catch(() => {});
  await db()`update bookings set status = 'Checked out', check_out = ${h.today}, checked_out_at = now() where id = ${first}`; // left a day late
  await bookings.checkIn(h.ctx, second);
  const range = { from: h.day(-3), to: h.today, mode: "Daily", by: "Checkin Date", timeZone: h.hotel.timeZone } as const;
  expect(performance(await reports.analyticsFacts(h.ctx, range), range).occupancy).toEqual([25, 25, 25, 25]);
});

it("Trend Analysis stays fast with many bookings", () => {
  const b = { id: "1", roomId: "1", status: "Checked out", checkIn: "2026-05-01", checkOut: "2026-05-03", nights: 2, rate: 10, segment: "Phone", mealPlan: "CP", paymentMode: "Prepaid", bookedAt: "2026-05-01T09:00:00Z", complimentary: false, checkedInAt: null } as const;
  const start = Date.now(), range = { from: "2023-01-01", to: "2026-12-31", mode: "Monthly", by: "Booking Date", timeZone: "Africa/Nairobi" } as const;
  trends({ rooms: 9, stays: [], bookings: Array.from({ length: 60_000 }, () => b) }, range, { mealPlans: ["CP"], paymentModes: ["Prepaid"] });
  expect(Date.now() - start).toBeLessThan(5000);
});

describe("signing in", () => {
  it("many wrong passwords at the same moment do not get past the limit", async () => {
    const h = await newHotel();
    const tries = await Promise.allSettled(Array.from({ length: 30 }, () => auth.signIn(h.username, "wrong-password", false)));
    const guessed = tries.filter((t) => t.status === "rejected" && /Wrong username/.test(String(t.reason))).length;
    expect(guessed).toBeLessThanOrEqual(10);
    // the ones that were let through count, so only the rest of the 10 are left
    for (let i = guessed; i < 10; i++) await refused(auth.signIn(h.username, "wrong-password", false), "Wrong username");
    await refused(auth.signIn(h.username, PASSWORD, false), "Too many wrong passwords");
  });
  it("a long hotel name still gives a Hotel ID", async () => {
    const slug = `${"a".repeat(59)} long name ${Date.now()}`;
    const name = `long.${Date.now()}`;
    await admin.addHotel("superadmin", { name: "Long", slug, city: "", phone: "", currency: "ETB", timeZone: "Africa/Nairobi", admin: "x", username: name, password: PASSWORD });
  });
});

it("Bill To follows a corrected name, but not when someone else pays", async () => {
  const h = await newHotel(), id = await h.book(101, 0, 2, { name: "Mohmed" });
  const other = await h.book(102, 0, 2, { name: "Hana", billTo: "Red Cross" });
  const edit = (b: string, name: string, billTo: string) => bookings.editBooking(h.ctx, b, { ...h.stay(b === id ? 101 : 102, 0, 2), guest: bookings.blankGuest(name), billTo });
  await payments.addPayment(h.ctx, id, cash(100));
  await edit(id, "Mohamed", "Mohmed");
  expect(await h.get(id)).toMatchObject({ guestName: "Mohamed", billTo: "Mohamed" });
  await guests.saveGuest(h.ctx, (await h.get(id)).guestId, { name: "Mohamed Ali" });
  expect(await h.get(id)).toMatchObject({ guestName: "Mohamed Ali", billTo: "Mohamed Ali" });
  // one guest of a group is another person, and the group still pays
  await bookings.createMany(h.ctx, { kind: "Groups", name: "Lake Tours", phone: "", roomTypeId: h.types[0].id, rooms: 2, checkIn: h.day(5), checkOut: h.day(6) });
  const [{ id: one, roomId }] = await db()<{ id: string; roomId: string }[]>`select id, room_id as "roomId" from bookings where bill_to = 'Lake Tours' and hotel_id = ${h.hotel.id} order by ref limit 1`;
  await bookings.editBooking(h.ctx, one, { ...h.stay(null, 5, 6, { name: "Abel", billTo: "Lake Tours" }), roomId });
  expect(await h.get(one)).toMatchObject({ guestName: "Abel", billTo: "Lake Tours" });
  // the money lists show the corrected name too
  const days = { from: h.today, to: h.today };
  expect((await payments.listMoney(h.ctx, { ...days, kind: "All", type: "All" })).map((p) => p.guest)).toEqual(["Mohamed Ali"]);
  expect(await reports.report(h.ctx, { ...days, kind: "Income Report", status: "All", q: "mohamed" })).toMatchObject({ rows: [{ payer: "Mohamed Ali", amount: 100 }] });
  await edit(other, "Hanna", "Red Cross");
  await guests.saveGuest(h.ctx, (await h.get(other)).guestId, { name: "Hanna B" });
  expect(await h.get(other)).toMatchObject({ guestName: "Hanna B", billTo: "Red Cross" });
});

describe("one change never touches its neighbours", () => {
  it("signing out ends only this session", async () => {
    const a = await newHotel(), b = await newHotel(), sign = async (name: string) => (await auth.signIn(name, PASSWORD, false)).token;
    const [desk, phone, other] = [await sign(a.username), await sign(a.username), await sign(b.username)];
    await auth.signOut(desk);
    expect(await auth.findSession(desk)).toBeNull();
    expect(await auth.findSession(phone)).toMatchObject({ username: a.username });
    expect(await auth.findSession(other)).toMatchObject({ username: b.username });
  });
  it("services, repairs, VIP guests and the payment filters", async () => {
    const h = await newHotel(), one = await h.book(101, 0, 1, { name: "One" }), two = await h.book(102, 0, 1, { name: "Two" });
    for (const id of [one, two]) { await bookings.checkIn(h.ctx, id); for (const name of ["Laundry", "Breakfast"]) await bookings.addService(h.ctx, id, { name, qty: 1, amount: 10 }); }
    const [first] = (await bookings.bookingDetail(h.ctx, one)).services;
    await refused(bookings.deleteService(h.ctx, two, first.id), "already deleted");
    await bookings.deleteService(h.ctx, one, first.id);
    expect([(await h.get(one)).services, (await h.get(two)).services]).toEqual([10, 20]);

    // a repair that started today is removed, one that started before keeps its past days
    for (const [no, from] of [[103, 0], [201, -2]]) await rooms.setOutOfOrder(h.ctx, { roomId: h.room(no).id, from: h.day(from), to: h.day(3), reason: "" });
    const left = async () => (await bookings.calendar(h.ctx, h.day(-5), h.day(5))).maintenance;
    for (const m of await left()) await rooms.endOutOfOrder(h.ctx, m.id, h.today);
    expect(await left()).toMatchObject([{ roomNo: 201, fromDate: h.day(-2), toDate: h.today }]);

    // joining two copies of a guest does not make other people VIP
    const vip = (name: string, phone: string) => ({ ...bookings.blankGuest(name, phone), vip: true });
    for (const [day, phone] of [[10, "0911000001"], [12, "0911000002"]] as const) await h.book(101, day, day + 1, { name: "Copy", phone });
    await h.book(102, 10, 11, { guest: vip("Star", "0911000009") });
    await db()`update guests set phone = '0911000001' where hotel_id = ${h.hotel.id} and name = 'Copy'`;
    expect(await guests.removeDuplicates(h.ctx)).toBe(1);
    expect((await guests.listGuests(h.ctx)).filter((g) => g.vip).map((g) => g.name)).toEqual(["Star"]);

    await payments.addPayment(h.ctx, one, cash(5));
    await payments.addPayment(h.ctx, two, { ...cash(7), type: "Ebirr" });
    await payments.addExpense(h.ctx, { category: "Water", date: h.today, type: "Cash", amount: 3, invoiceNo: "", details: "" });
    const list = async (kind: string, type: string) => (await payments.listMoney(h.ctx, { from: h.today, to: h.today, kind, type })).map((m) => m.received - m.paid).sort((x, y) => x - y);
    expect([await list("All", "All"), await list("Payment", "All"), await list("All", "Cash"), await list("Payment", "Cash"), await list("Expense", "Ebirr")]).toEqual([[-3, 5, 7], [5, 7], [-3, 5], [5], []]);
  });
});

it("the same window sent twice saves the money once", async () => {
  const h = await newHotel(), a = await h.book(101, 0, 1), b = await h.book(102, 0, 1), key = () => crypto.randomUUID(), pay = { ...cash(300), once: key() };
  // the second try can come after the first, or while it is still busy
  expect(await payments.addPayment(h.ctx, a, pay)).toBe(1);
  expect(await payments.addPayment(h.ctx, a, pay)).toBe(1);
  const both = { ...cash(200), once: key() };
  expect(await Promise.all([1, 2, 3].map(() => payments.addPayment(h.ctx, a, both)))).toEqual([2, 2, 2]);
  expect((await h.get(a)).balance).toBe(500);
  // another window is another payment, and another amount is not silently ignored
  expect(await payments.addPayment(h.ctx, a, { ...cash(300), once: key() })).toBe(3);
  await refused(payments.addPayment(h.ctx, a, { ...pay, amount: 100 }), "Cash 300 was already saved from this window");
  await refused(payments.addPayment(h.ctx, b, pay), "was already saved from this window");
  expect((await h.get(a)).balance).toBe(200);
  const deposit = { name: "Ali", date: h.today, type: "Cash", amount: 5, details: "", once: key() }, expense = { category: "Water", date: h.today, type: "Cash", amount: 6, invoiceNo: "", details: "", once: key() };
  await Promise.all([1, 2, 3].flatMap(() => [payments.addDeposit(h.ctx, deposit), payments.addExpense(h.ctx, expense)]));
  const lines = await payments.listMoney(h.ctx, { from: h.today, to: h.today, kind: "All", type: "All" });
  expect(lines.map((m) => m.received - m.paid).sort((x, y) => x - y)).toEqual([-6, 5, 200, 300, 300]);
  // a key of another hotel gives nothing away and saves nothing
  const other = await newHotel(), c = await other.book(101, 0, 1);
  await expect(payments.addPayment(other.ctx, c, pay)).rejects.toThrow();
  expect([(await other.get(c)).paid, (await h.get(b)).paid]).toEqual([0, 0]);
});

it("bookings and services are not made twice either", async () => {
  const h = await newHotel(), key = () => crypto.randomUUID(), one = key(), many = key(), service = { name: "Laundry", qty: 1, amount: 10, once: key() };
  const book = (rate: number) => bookings.createBooking(h.ctx, { ...h.stay(null, 0, 1, { name: "Twice" }), rate }, one);
  expect([await book(50), await book(50)]).toEqual([one, one]);
  await refused(book(60), /^This was already saved as HD-/);
  const group = { kind: "Groups", name: "Team", phone: "", roomTypeId: h.types[0].id, rooms: 2, checkIn: h.day(3), checkOut: h.day(4), once: many } as const;
  for (let i = 0; i < 2; i++) expect(await bookings.createMany(h.ctx, group)).toBe(2);
  await refused(bookings.createMany(h.ctx, { ...group, rooms: 3 }), "2 rooms were already reserved");
  const file = [1, 2].map((n) => ({ name: `File ${n}`, phone: "", email: "", roomType: "Single", room: null, checkIn: h.day(20), checkOut: h.day(21), rate: null, pax: 1 })), upload = key();
  for (let i = 0; i < 2; i++) expect(await bookings.importBookings(h.ctx, file, upload)).toBe(2);
  expect(await bookings.listBookings(h.ctx, { from: h.day(20), to: h.day(20), by: "Checkin Date", cancelled: false })).toHaveLength(2);
  const stay = await h.book(101, 0, 1);
  await bookings.checkIn(h.ctx, stay);
  for (let i = 0; i < 2; i++) await bookings.addService(h.ctx, stay, service);
  await refused(bookings.addService(h.ctx, stay, { ...service, qty: 2 }), "Laundry x 1 was already saved");
  expect((await h.get(stay)).services).toBe(10);
  expect(await bookings.listBookings(h.ctx, { from: h.day(0), to: h.day(3), by: "Checkin Date", cancelled: false })).toHaveLength(4);
});

it("Remove Duplicates keeps the photo id of the guest that stays, or takes the one of the copy", async () => {
  const h = await newHotel(), png = (n: number) => Buffer.from(`89504e470d0a1a0a0${n}`, "hex");
  for (const [name, mine, copy, left] of [["Both", 1, 2, 1], ["Only Copy", 0, 3, 3]] as const) {
    await h.book(null, 20, 21, { name, phone: "0911222333" });
    const [keep] = await guests.listGuests(h.ctx, name);
    const [{ id: drop }] = await db()<{ id: string }[]>`insert into guests (hotel_id, name) values (${h.hotel.id}, ${name}) returning id`;
    if (mine) await guests.savePhoto(h.ctx, keep.id, png(mine));
    await guests.savePhoto(h.ctx, drop, png(copy));
    expect(await guests.removeDuplicates(h.ctx)).toBe(1);
    expect((await guests.readPhoto(h.ctx, keep.id))?.data).toEqual(png(left));
  }
});

it("an old Room Type window is refused when only the rate, only the name or only the rooms changed", async () => {
  const h = await newHotel(), t = h.types.find((x) => x.name === "Single")!, seen = { name: "Single", rate: 1000, rooms: "101-103" };
  for (const other of [{ ...seen, rate: 1200 }, { ...seen, name: "Solo" }, { ...seen, rooms: "101-102" }]) {
    await refused(rooms.saveRoomType(h.ctx, t.id, seen, other), "Someone else changed this Room Type");
  }
});

it("a copy without an ID number is joined with the guest who has one, and two ID numbers are never joined", () => {
  const g = (id: string, idNumber: string) => ({ id, name: "Hodan", phone: "0911", idNumber });
  expect(guests.findDuplicates([g("a", ""), g("b", "EP1")])).toEqual([{ keep: "b", drop: ["a"] }]);
  expect(guests.findDuplicates([g("a", "EP1"), g("b", "EP2"), g("c", "")])).toEqual([]);
});
