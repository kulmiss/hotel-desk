import { beforeAll, describe, expect, it } from "vitest";
import * as bookings from "@/server/services/bookings";
import * as guests from "@/server/services/guests";
import * as payments from "@/server/services/payments";
import * as reports from "@/server/services/reports";
import * as rooms from "@/server/services/rooms";
import { db } from "@/server/db";
import { cash, newHotel, refused, type TestHotel } from "./helpers";

let h: TestHotel;
beforeAll(async () => { h = await newHotel(); });

describe("one room, one guest", () => {
  it("refuses overlapping nights, allows the same day out and in", async () => {
    await h.book(101, 10, 12);
    await refused(h.book(101, 11, 13), "Room 101 is not available");
    await refused(h.book(101, 9, 14), "Room 101 is not available");
    await h.book(101, 12, 13);
    await h.book(101, 9, 10);
  });
  it("lets only one of ten people take the same room at the same moment", async () => {
    const all = await Promise.allSettled(Array.from({ length: 10 }, (_, i) => h.book(102, 20, 22, { name: `Guest ${i}` })));
    expect(all.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });
  it("group bookings at the same moment never share a room", async () => {
    const many = () => bookings.createMany(h.ctx, { kind: "Groups", name: "Tour", phone: "", roomTypeId: h.types[0].id, rooms: 2, checkIn: h.day(30), checkOut: h.day(31) });
    const all = await Promise.allSettled([many(), many()]);
    expect(all.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    await refused(many(), "Only 1 rooms are available");
  });
  it("numbers bookings without gaps or repeats", async () => {
    const ids = await Promise.all([40, 41, 42].map((d) => h.book(101, d, d + 1)));
    const refs = (await Promise.all(ids.map(h.get))).map((b) => +b.ref.slice(3)).sort((a, b) => a - b);
    expect([refs[1] - refs[0], refs[2] - refs[1]]).toEqual([1, 1]);
  });
  it("keeps out-of-order rooms free of bookings", async () => {
    await rooms.setOutOfOrder(h.ctx, { roomId: h.room(103).id, from: h.day(50), to: h.day(52), reason: "Paint" });
    await refused(h.book(103, 51, 53), "Room 103 is not available");
    await h.book(103, 52, 53);
    await refused(rooms.setOutOfOrder(h.ctx, { roomId: h.room(103).id, from: h.day(52), to: h.day(54), reason: "" }), "not available");
  });
  it("refuses wrong dates and a room of another type", async () => {
    await refused(h.book(101, 60, 60), "Check-Out Date must be after");
    await refused(h.book(101, 60, 500), "at most 365 nights");
    await refused(bookings.createBooking(h.ctx, { ...h.stay(101, 60, 61), roomTypeId: h.room(201).typeId }), "Room 101 is a Single");
  });
});

describe("a stay from arrival to departure", () => {
  it("adds up room, services, discount and payments", async () => {
    const id = await h.book(101, 0, 2);
    await refused(bookings.addService(h.ctx, id, { name: "Laundry", qty: 1, amount: 50 }), "after Check in");
    await bookings.checkIn(h.ctx, id);
    await refused(bookings.checkIn(h.ctx, id), "This booking is Checked in");
    await bookings.addService(h.ctx, id, { name: "Laundry", qty: 3, amount: 33.35 });
    await bookings.setDiscount(h.ctx, id, { value: 10, type: "Percent" });
    expect(await h.get(id)).toMatchObject({ nights: 2, roomAmount: 2000, services: 100.05, discount: 210.01, total: 1890.04, balance: 1890.04 });

    await refused(payments.addPayment(h.ctx, id, cash(2000)), "more than the balance");
    await refused(payments.addPayment(h.ctx, id, cash(0)), "Enter an amount");
    await payments.addPayment(h.ctx, id, cash(890.04));
    await refused(bookings.setDiscount(h.ctx, id, { value: 1500, type: "Amount" }), "not above the balance");
    await refused(bookings.checkOut(h.ctx, id), "Pay the balance of ETB 1,000.00");
    await refused(bookings.checkOut(h.ctx, id, cash(500)), "Pay the full balance");
    await refused(bookings.closeBooking(h.ctx, id, "Cancelled", ""), "This booking is Checked in");
    await bookings.checkOut(h.ctx, id, cash(1000));
    // left early: the room is free again, the invoice still has both nights
    expect(await h.get(id)).toMatchObject({ status: "Checked out", checkOut: h.today, nights: 2, balance: 0 });
    await h.book(101, 0, 1);
  });
  it("two people paying the same balance at once: only one payment counts", async () => {
    const id = await h.book(102, 0, 1);
    const all = await Promise.allSettled([1, 2, 3].map(() => payments.addPayment(h.ctx, id, cash(1000))));
    expect(all.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect((await h.get(id)).balance).toBe(0);
  });
  it("checks in only on the right days", async () => {
    await refused(bookings.checkIn(h.ctx, await h.book(103, 1, 2)), "Check-In Date is");
    await refused(bookings.checkIn(h.ctx, await h.book(103, -2, -1)), "Check-Out Date was");
    await refused(bookings.checkIn(h.ctx, await h.book(null, 0, 1)), "Choose a Room No first");
  });
  it("moves to another room and keeps the rate", async () => {
    const id = await h.book(103, 0, 1);
    await bookings.checkIn(h.ctx, id);
    expect((await bookings.exchangeOptions(h.ctx, id)).map((r) => r.number)).toEqual([201]);
    await refused(bookings.exchangeRoom(h.ctx, id, h.room(102).id), "Room 102 is not available");
    await bookings.exchangeRoom(h.ctx, id, h.room(201).id);
    expect(await h.get(id)).toMatchObject({ roomNo: 201, roomType: "Double", rate: 1000 });
  });
  it("cancelling frees the room", async () => {
    const id = await h.book(101, 70, 71);
    await refused(bookings.closeBooking(h.ctx, id, "No Show", ""), "Use Cancel booking");
    await bookings.closeBooking(h.ctx, id, "Cancelled", "changed plans");
    expect(await h.get(id)).toMatchObject({ status: "Cancelled", balance: 0 });
    await h.book(101, 70, 71);
    await refused(payments.addPayment(h.ctx, id, cash(1)), "marked Cancelled");
    await refused(bookings.editBooking(h.ctx, id, h.stay(101, 80, 81)), "marked Cancelled");
  });
});

describe("editing", () => {
  it("cannot move onto another booking, or below what was paid", async () => {
    const a = await h.book(101, 100, 102, { name: "Edit A" });
    await h.book(101, 102, 104, { name: "Edit B" });
    await refused(bookings.editBooking(h.ctx, a, h.stay(101, 100, 103, { name: "Edit A" })), "not available");
    await payments.addPayment(h.ctx, a, cash(2000));
    await refused(bookings.editBooking(h.ctx, a, h.stay(101, 100, 101, { name: "Edit A" })), "already paid 2,000.00");
    await bookings.editBooking(h.ctx, a, h.stay(101, 100, 102, { name: "Edit A", rate: 1200 }));
    expect(await h.get(a)).toMatchObject({ rate: 1200, balance: 400 });
  });
  it("a new name does not rename the guest of older stays", async () => {
    const a = await h.book(101, 110, 111, { name: "Old Name", phone: "0900555111" }), b = await h.book(101, 112, 113, { name: "Old Name", phone: "0900555111" });
    expect((await h.get(a)).guestId).toBe((await h.get(b)).guestId);
    await bookings.editBooking(h.ctx, b, h.stay(101, 112, 113, { name: "New Name", phone: "0900555112" }));
    expect((await h.get(a)).guestName).toBe("Old Name");
    expect((await h.get(b)).guestName).toBe("New Name");
    expect(await guests.listGuests(h.ctx, "+251 900 555-112")).toMatchObject([{ name: "New Name" }]);
    expect(await guests.findGuests(h.ctx, "+251900555111")).toMatchObject([{ name: "Old Name" }]);
  });
  it("an upload with one wrong row saves nothing", async () => {
    const row = { name: "Upload One", phone: "", email: "", roomType: "single", room: 101, checkIn: h.day(120), checkOut: h.day(121), rate: null, pax: 1 };
    await refused(bookings.importBookings(h.ctx, [row, row]), /^Row 3: Room 101 is not available/);
    expect(await guests.listGuests(h.ctx, "Upload One")).toHaveLength(0);
    expect(await bookings.importBookings(h.ctx, [row])).toBe(1);
  });
});

describe("room types", () => {
  it("cannot remove a room that is in use, or share a number", async () => {
    await refused(rooms.saveRoomType(h.ctx, h.room(101).typeId, { name: "Single", rate: 1000, rooms: "102-103" }), "Room 101 has a guest or a booking");
    await refused(rooms.saveRoomType(h.ctx, null, { name: "Suite", rate: 1, rooms: "201" }), "already in another Room Type");
    await refused(rooms.saveRoomType(h.ctx, null, { name: "single", rate: 1, rooms: "901" }), "already used");
    await refused(rooms.deleteRoomType(h.ctx, h.room(101).typeId), "has a guest or a booking");
  });
  it("an unused one can be deleted", async () => {
    await rooms.saveRoomType(h.ctx, null, { name: "Suite", rate: 1, rooms: "901" });
    const t = (await rooms.listRoomTypes(h.ctx)).find((x) => x.name === "Suite")!;
    await rooms.deleteRoomType(h.ctx, t.id);
    expect((await rooms.listRoomTypes(h.ctx)).map((x) => x.name)).toEqual(["Single", "Double"]);
  });
});

describe("guests", () => {
  it("merging copies keeps every stay", async () => {
    const a = await h.book(102, 130, 131, { name: "Twice Here", phone: "0900555120" });
    await guests.saveGuest(h.ctx, (await h.get(a)).guestId, { name: "Twice Here", phone: "" });
    await h.book(102, 131, 132, { name: "Twice Here", phone: "0900555120" });
    expect(await guests.listGuests(h.ctx, "twice")).toHaveLength(2);
    await guests.removeDuplicates(h.ctx);
    const left = await guests.listGuests(h.ctx, "twice");
    expect(left).toHaveLength(1);
    expect(left[0]).toMatchObject({ stays: 2, phone: "0900555120", totalValue: 2000 });
  });
  it("accepts only real pictures", async () => {
    const id = (await guests.listGuests(h.ctx, "twice"))[0].id, png = Buffer.from("89504e470d0a1a0a00", "hex");
    await refused(guests.savePhoto(h.ctx, id, Buffer.from("<script>alert(1)</script>")), "Choose a JPG");
    await guests.savePhoto(h.ctx, id, png);
    expect(await guests.readPhoto(h.ctx, id)).toMatchObject({ mime: "image/png", data: png });
  });
});

describe("money and reports agree", () => {
  it("dashboard, income report and expenses", async () => {
    const x = await newHotel("Money Hotel"), id = await x.book(101, 0, 2);
    await bookings.checkIn(x.ctx, id);
    await payments.addPayment(x.ctx, id, cash(500));
    await payments.addDeposit(x.ctx, { name: "Tour Company", date: x.today, type: "Cbe", amount: 250.5, details: "" });
    await payments.addExpense(x.ctx, { category: "Water", date: x.today, type: "Cash", amount: 99, invoiceNo: "", details: "" });
    expect(() => payments.addExpense(x.ctx, { category: "Water", date: x.day(1), type: "Cash", amount: 99, invoiceNo: "", details: "" })).toThrow("cannot be after today");
    const d = await reports.dashboard(x.ctx);
    expect(d).toMatchObject({ rooms: 4, inHouse: 1, received: 750.5, balance: 1500, adr: 1000, arrivals: { total: 1, done: 1 }, counts: { occupied: 1, available: 3 } });
    expect(d.revenue.reduce((a, b) => a + b)).toBe(750.5);
    const money = await payments.listMoney(x.ctx, { from: x.today, to: x.today, kind: "All", type: "All" });
    expect(money.map((m) => m.received - m.paid).reduce((a, b) => a + b)).toBe(651.5);
    const income = await reports.report(x.ctx, { kind: "Income Report", from: x.today, to: x.today, status: "All", q: "" });
    expect(income.rows).toHaveLength(2);
    expect(await payments.unpaid(x.ctx)).toMatchObject([{ balance: 1500 }]);
  });
  it("a guest who arrived and left today still counts as an arrival", async () => {
    const x = await newHotel("Short Stay"), id = await x.book(101, 0, 1), seen = async () => (await reports.dashboard(x.ctx)).arrivals;
    await bookings.checkIn(x.ctx, id);
    await bookings.checkOut(x.ctx, id, cash(1000));
    expect(await seen()).toEqual({ total: 1, done: 1 });
  });
  it("a guest who is late to leave is on today's Departure and Complimentary reports", async () => {
    const x = await newHotel("Late Free"), id = await bookings.createBooking(x.ctx, { ...x.stay(101, -2, 0), complimentary: true, rate: 0 });
    await bookings.checkIn(x.ctx, id);
    await db()`update bookings set check_out = ${x.day(-1)} where id = ${id}`;
    const on = async (kind: reports.ReportKind, day: string) => (await reports.report(x.ctx, { kind, from: day, to: day, status: "All", q: "" })).rows.length;
    for (const kind of ["Departure Report", "Complimentary Rooms"] as const) {
      expect([kind, await on(kind, x.today), await on(kind, x.day(-1)), await on(kind, x.day(1))]).toEqual([kind, 1, 1, 0]);
    }
    expect((await reports.dashboard(x.ctx)).departures.total).toBe(1);
  });
  it("every report opens", async () => {
    for (const kind of reports.REPORT_KINDS) expect((await reports.report(h.ctx, { kind, from: h.day(-5), to: h.day(40), status: "All", q: "" })).rows).toBeInstanceOf(Array);
  });
  it("writes every change in the log", async () => {
    const logs = await reports.listLogs(h.ctx, { from: h.today, to: h.today, roomType: "All", room: null, folio: "", ref: "", actions: [] });
    for (const a of ["New Booking", "Check in", "Check out", "Payment", "Discount", "Exchange Room", "Cancelled", "Edit Booking", "Out Of Order"]) expect(logs.map((l) => l.action)).toContain(a);
  });
});
