import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/server/db";
import { inHotel } from "@/server/tenant";
import * as admin from "@/server/services/superadmin";
import * as auth from "@/server/services/auth";
import * as bookings from "@/server/services/bookings";
import { hashPassword } from "@/server/password";
import { cash, newHotel, PASSWORD, refused, type TestHotel } from "./helpers";

// the real server actions run here; only Next's own request functions are replaced
const jar = vi.hoisted(() => ({ token: "" }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ refresh: () => {} }));
vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("redirect"); }, notFound: () => { throw new Error("not found"); } }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => (jar.token ? { value: jar.token } : undefined) }) }));
const hotelActions = await import("@/actions/hotel"), adminActions = await import("@/actions/superadmin");

let a: TestHotel, b: TestHotel, bookingA = "";
const SUPER = `super.${process.pid}`;
beforeAll(async () => {
  a = await newHotel("Hotel A");
  b = await newHotel("Hotel B");
  bookingA = await a.book(101, 0, 1, { name: "Secret Guest" });
  await db()`insert into users ${db()({ username: SUPER, name: "Superadmin", isSuperadmin: true, passwordHash: await hashPassword(PASSWORD) })}`;
});
const signIn = async (username: string) => { jar.token = (await auth.signIn(username, PASSWORD, false)).token; };
const roleId = async (name: string) => (await admin.listRoles()).find((r) => r.name === name)!.id;
const addUser = async (h: TestHotel, role: string, username: string) =>
  admin.saveUser("superadmin", null, { name: role, phone: "", hotelId: h.hotel.id, roleId: await roleId(role), username, status: "Active", password: PASSWORD });

describe("hotels never see each other", () => {
  it("through the services", async () => {
    await refused(bookings.bookingDetail(b.ctx, bookingA), "no longer exists");
    await refused(bookings.checkIn(b.ctx, bookingA), "no longer exists");
    await refused(bookings.createBooking(b.ctx, a.stay(102, 0, 1)), "Choose a Room Type");
  });
  it("even when a query forgets to filter by hotel", async () => {
    await inHotel(b.ctx, async (tx) => {
      expect(await tx`select 1 from bookings`).toHaveLength(0);
      expect(await tx`select 1 from booking_rows`).toHaveLength(0);
      expect(await tx`select 1 from hotels`).toHaveLength(1);
      expect((await tx`update rooms set active = false where hotel_id = ${a.hotel.id}`).count).toBe(0);
    });
  });
  it("cannot write into another hotel", async () => {
    await expect(inHotel(b.ctx, (tx) => tx`insert into guests ${tx({ hotelId: a.hotel.id, name: "X" })}`)).rejects.toThrow("row-level security");
    // a row of hotel B that points at a guest of hotel A
    const { guestId } = await a.get(bookingA);
    await expect(inHotel(b.ctx, (tx) => tx`insert into bookings ${tx({ hotelId: b.hotel.id, ref: "X", folioNo: "X", guestId, roomTypeId: b.types[0].id, checkIn: b.today, checkOut: b.day(1), status: "Unassigned", rate: 1, bookedBy: "x" })}`)).rejects.toThrow("foreign key");
  });
  it("cannot read passwords or sessions, or change money and logs", async () => {
    for (const q of ["select password_hash from users", "select 1 from sessions", "update payments set amount = 1", "delete from payments", "delete from activity_logs", "update users set name = 'x'", "insert into roles (name) values ('x')"]) {
      await expect(inHotel(a.ctx, (tx) => tx.unsafe(q)), q).rejects.toThrow("permission denied");
    }
    await expect(db()`delete from activity_logs`).rejects.toThrow("cannot be changed");
  });
});

describe("roles", () => {
  beforeEach(() => { jar.token = ""; });
  const payment = cash(10);
  it("signed out: nothing works", async () => {
    expect(await hotelActions.checkInAction(a.hotel.slug, { id: bookingA })).toMatchObject({ ok: false, error: /session has ended/ });
    expect(await adminActions.setHotelStatusAction({ id: a.hotel.id, status: "Suspended" })).toMatchObject({ ok: false });
  });
  it("another hotel's address does not work", async () => {
    await signIn(b.username);
    expect((await hotelActions.getBookingAction(a.hotel.slug, { id: bookingA })).ok).toBe(false);
  });
  it("a hotel admin cannot do the superadmin's work", async () => {
    await signIn(a.username);
    const no = { ok: false, error: "Only the superadmin can do this" };
    expect(await adminActions.setHotelStatusAction({ id: b.hotel.id, status: "Suspended" })).toEqual(no);
    expect(await adminActions.saveUserAction({ id: null, name: "x", phone: "", hotelId: a.hotel.id, roleId: await roleId("Manager"), username: "sneaky", status: "Active", password: PASSWORD })).toEqual(no);
    expect(await adminActions.saveRoleAction({ id: null, name: "x", description: "", permissions: { Dashboard: ["view"] } })).toEqual(no);
    expect(await adminActions.resetPasswordAction({ id: a.hotel.id, password: PASSWORD })).toEqual(no);
  });
  it("Reception can pay and check in, not cancel, add expenses or change rooms", async () => {
    const name = `reception.${process.pid}`;
    await addUser(a, "Reception", name);
    await signIn(name);
    const no = { ok: false, error: "Your role cannot do this" };
    expect(await hotelActions.addPaymentAction(a.hotel.slug, { id: bookingA, payment })).toMatchObject({ ok: true });
    expect(await hotelActions.closeBookingAction(a.hotel.slug, { id: bookingA, status: "Cancelled", comments: "" })).toEqual(no);
    expect(await hotelActions.addExpenseAction(a.hotel.slug, { category: "Water", date: a.today, type: "Cash", amount: 5, invoiceNo: "", details: "" })).toEqual(no);
    expect(await hotelActions.saveRoomTypeAction(a.hotel.slug, { id: null, name: "x", rate: "1", rooms: "1" })).toEqual(no);
  });
  it("a changed role works at once, without a new sign in", async () => {
    await admin.saveRole("superadmin", null, { name: `Payer ${process.pid}`, description: "", permissions: { Payments: ["add"] } });
    const name = `payer.${process.pid}`, id = await roleId(`Payer ${process.pid}`);
    await addUser(a, `Payer ${process.pid}`, name);
    await signIn(name);
    expect((await hotelActions.addPaymentAction(a.hotel.slug, { id: bookingA, payment })).ok).toBe(true);
    await admin.saveRole("superadmin", id, { name: `Payer ${process.pid}`, description: "", permissions: { Payments: ["view"] } });
    expect((await hotelActions.addPaymentAction(a.hotel.slug, { id: bookingA, payment })).ok).toBe(false);
    await refused(admin.deleteRole("superadmin", id), "still have this role");
  });
  it("the superadmin can do both", async () => {
    await signIn(SUPER);
    expect((await hotelActions.getBookingAction(a.hotel.slug, { id: bookingA })).ok).toBe(true);
    expect((await adminActions.editHotelAction({ id: a.hotel.id, name: "Hotel A", city: "Adama", phone: "", currency: "USD", timeZone: "Africa/Addis_Ababa" })).ok).toBe(true);
    expect((await admin.findHotel(a.hotel.slug))!.currency).toBe("USD");
  });
  it("wrong input gives a message, never a crash", async () => {
    await signIn(a.username);
    for (const bad of [{ id: "1 or 1=1" }, {}, null]) expect(await hotelActions.checkInAction(a.hotel.slug, bad as never)).toMatchObject({ ok: false, error: expect.any(String) });
    expect(await hotelActions.addPaymentAction(a.hotel.slug, { id: bookingA, payment: { ...payment, amount: "abc" } })).toMatchObject({ ok: false, error: "Enter an amount" });
    expect(await hotelActions.uploadGuestsAction(a.hotel.slug, { csv: "Name,Phone\nAbel,1\n,2" })).toMatchObject({ ok: false, error: "Row 3: Name is required" });
    // files that were saved by Excel
    expect(await hotelActions.uploadGuestsAction(a.hotel.slug, { csv: "Name,Phone\nAbel,2.51911E+11" })).toMatchObject({ ok: false, error: expect.stringContaining("Row 2: Excel shortened the Phone") });
    const line = (day: string, rate: string) => ({ csv: `Customer Name,CheckIn,CheckOut,Category,Rate\nExcel Guest,${day},2031-01-02,Single,${rate}` });
    expect(await hotelActions.uploadBookingsAction(a.hotel.slug, line("1/1/2031", "5"))).toMatchObject({ ok: false, error: "Row 2: CheckIn must look like 2026-12-28" });
    expect(await hotelActions.uploadBookingsAction(a.hotel.slug, line("2031-01-01", '"1,5"'))).toMatchObject({ ok: false });
    expect(await hotelActions.uploadBookingsAction(a.hotel.slug, line("2031-01-01", '"1,200.50"'))).toMatchObject({ ok: true });
    const [{ rate }] = await db()<{ rate: number }[]>`select rate from bookings where hotel_id = ${a.hotel.id} and check_in = '2031-01-01'`;
    expect(rate).toBe(1200.5);
    expect(await hotelActions.uploadBookingsAction(a.hotel.slug, { csv: "Name\nAbel" })).toMatchObject({ ok: false, error: "The file needs these columns: Customer Name, CheckIn, CheckOut, Category" });
  });
});

describe("signing in", () => {
  it("does not say which part was wrong", async () => {
    await refused(auth.signIn(a.username, "wrong-password", false), /^Wrong username or password$/);
    await refused(auth.signIn("nobody.here", PASSWORD, false), /^Wrong username or password$/);
  });
  it("stops after 10 wrong passwords, until the superadmin sets a new one", async () => {
    const name = `locked.${process.pid}`;
    await addUser(b, "Manager", name);
    for (let i = 0; i < 10; i++) await refused(auth.signIn(name, "wrong-password", false), "Wrong username");
    await refused(auth.signIn(name, PASSWORD, false), "Too many wrong passwords");
    const u = (await admin.listUsers()).find((x) => x.username === name)!;
    await admin.resetPassword("superadmin", u.id, "another-password");
    await auth.signIn(name, "another-password", false);
  });
  it("a disabled username and a suspended hotel are out at once", async () => {
    const name = `leaver.${process.pid}`;
    await addUser(b, "Manager", name);
    const mine = (await auth.signIn(name, PASSWORD, false)).token, boss = (await auth.signIn(b.username, PASSWORD, true)).token;
    await admin.setUserStatus("superadmin", (await admin.listUsers()).find((x) => x.username === name)!.id, "Disabled");
    expect(await auth.findSession(mine)).toBeNull();
    await refused(auth.signIn(name, PASSWORD, false), "disabled");
    expect(await auth.findSession(boss)).not.toBeNull();
    await admin.setHotelStatus("superadmin", b.hotel.id, "Suspended");
    expect(await auth.findSession(boss)).toBeNull();
    await refused(auth.signIn(b.username, PASSWORD, false), "suspended");
    await admin.setHotelStatus("superadmin", b.hotel.id, "Active");
  });
  it("a new password signs out the other devices only", async () => {
    const one = (await auth.signIn(a.username, PASSWORD, false)).token, two = (await auth.signIn(a.username, PASSWORD, false)).token;
    const { id } = (await auth.findSession(one))!;
    await refused(auth.changePassword(id, one, "wrong-password", "new-password-1"), "Current Password is wrong");
    await refused(auth.changePassword(id, one, PASSWORD, "short"), "at least 8");
    await auth.changePassword(id, one, PASSWORD, "new-password-1");
    expect(await auth.findSession(one)).not.toBeNull();
    expect(await auth.findSession(two)).toBeNull();
    await auth.signOut(one);
    expect(await auth.findSession(one)).toBeNull();
  });
  it("a password reset wins over a change that had already started", async () => {
    const name = `reset.${process.pid}`;
    await addUser(a, "Manager", name);
    const { token } = await auth.signIn(name, PASSWORD, false), { id } = (await auth.findSession(token))!;
    const change = auth.changePassword(id, token, PASSWORD, "their-password-1");
    await db()`update users set password_hash = 'reset meanwhile' where id = ${id}`;
    await refused(change, "Current Password is wrong");
  });
  it("usernames, Hotel IDs and the Hotel Admin role are protected", async () => {
    await refused(addUser(a, "Manager", a.username), "already used");
    await refused(addUser(a, "Manager", "has space"), "no spaces");
    await refused(admin.deleteRole("superadmin", await roleId("Hotel Admin")), "cannot be deleted");
    await refused(admin.addHotel("superadmin", { name: "Copy", slug: a.hotel.slug, city: "", phone: "", currency: "ETB", timeZone: "Africa/Nairobi", admin: "x", username: `copy.${process.pid}`, password: PASSWORD }), "Hotel ID is already used");
    // the failed hotel left nothing behind
    expect((await admin.listUsers()).some((u) => u.username.startsWith("copy."))).toBe(false);
  });
});
