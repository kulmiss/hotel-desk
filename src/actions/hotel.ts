"use server";
import { z } from "zod";
import { hotelAction } from "@/server/action";
import * as f from "@/server/schemas";
import * as bookings from "@/server/services/bookings";
import * as guests from "@/server/services/guests";
import * as payments from "@/server/services/payments";
import * as reports from "@/server/services/reports";
import * as rooms from "@/server/services/rooms";
import { csvRecords } from "@/lib/csv";
import { isDay } from "@/lib/dates";
import { UserError } from "@/lib/result";
import type { Permissions } from "@/lib/permissions";
import { allows } from "@/lib/permissions";

const byId = z.object({ id: f.id }), none = { data: undefined };

// ----- looking at a booking: every screen that shows bookings can open one
const SEE = [["Stay View"], ["Rooms View"], ["Reservation"], ["Reports"], ["Guests"], ["Logs"]] as Parameters<typeof hotelAction>[0];
export const getBookingAction = hotelAction(SEE, byId, async (ctx, i) => {
  const d = await bookings.bookingDetail(ctx, i.id);
  return { data: { ...d, payments: allows(ctx.permissions as Permissions, "Payments") ? d.payments : [] } };
}, { reads: true });
export const bookingLogsAction = hotelAction(SEE, byId, async (ctx, i) => ({ data: [...(await reports.bookingLogs(ctx, i.id))] }), { reads: true });
export const guestStaysAction = hotelAction([["Guests"]], byId, async (ctx, i) => ({ data: [...(await guests.guestStays(ctx, i.id))] }), { reads: true });
export const findGuestsAction = hotelAction([["Reservation", "add"], ["Reservation", "edit"]], z.object({ q: z.string().trim().min(2).max(80) }),
  async (ctx, i) => ({ data: [...(await guests.findGuests(ctx, i.q))] }), { reads: true });
export const availableRoomsAction = hotelAction([["Reservation", "add"], ["Reservation", "edit"]],
  z.object({ typeId: f.id, from: f.day(), to: f.day(), skipBooking: f.id.nullable() }),
  async (ctx, i) => ({ data: (await bookings.availableRooms(ctx, i)).map((r) => ({ id: r.id, number: r.number })) }), { reads: true });
export const exchangeOptionsAction = hotelAction([["Reservation", "edit"]], byId,
  async (ctx, i) => ({ data: [...(await bookings.exchangeOptions(ctx, i.id))] }), { reads: true });
export const unpaidAction = hotelAction([["Payments", "add"]], z.object({}), async (ctx) => ({ data: [...(await payments.unpaid(ctx))] }), { reads: true });

// ----- bookings
export const createBookingAction = hotelAction([["Reservation", "add"]], f.booking.extend({ once: f.once }), async (ctx, { once, ...i }) => ({ message: "Reservation created", data: await bookings.createBooking(ctx, i, once) }));
export const createManyAction = hotelAction([["Reservation", "add"]], f.many, async (ctx, i) => ({ message: `${await bookings.createMany(ctx, i)} rooms reserved`, ...none }));
export const editBookingAction = hotelAction([["Reservation", "edit"]], byId.extend({ booking: f.booking, seen: f.seen.optional(), was: f.was.optional() }), async (ctx, i) => {
  await bookings.editBooking(ctx, i.id, i.booking, i.seen, i.was);
  return { message: "Booking saved", ...none };
});
export const checkInAction = hotelAction([["Reservation", "edit"]], byId, async (ctx, i) => ({ message: `${await bookings.checkIn(ctx, i.id)} is checked in`, ...none }));
export const checkOutAction = hotelAction([["Reservation", "edit"]], byId.extend({ payment: f.payment.optional() }), async (ctx, i) => {
  if (i.payment && !allows(ctx.permissions, "Payments", "add")) throw new UserError("Your role cannot add payments");
  return { message: `${await bookings.checkOut(ctx, i.id, i.payment)} is checked out`, ...none };
});
export const closeBookingAction = hotelAction([["Reservation", "del"]], byId.extend({ status: z.enum(["Cancelled", "No Show"]), comments: f.text }), async (ctx, i) => {
  await bookings.closeBooking(ctx, i.id, i.status, i.comments);
  return { message: `Booking marked ${i.status}`, ...none };
});
export const exchangeRoomAction = hotelAction([["Reservation", "edit"]], byId.extend({ roomId: f.id }), async (ctx, i) => ({ message: `Moved to room ${await bookings.exchangeRoom(ctx, i.id, i.roomId)}`, ...none }));
export const addServiceAction = hotelAction([["Reservation", "edit"]], byId.extend({ service: f.service }), async (ctx, i) => {
  await bookings.addService(ctx, i.id, i.service);
  return { message: "Service added", ...none };
});
export const deleteServiceAction = hotelAction([["Reservation", "edit"]], byId.extend({ serviceId: f.id }), async (ctx, i) => {
  await bookings.deleteService(ctx, i.id, i.serviceId);
  return { message: "Service deleted", ...none };
});
export const setDiscountAction = hotelAction([["Reservation", "edit"]], byId.extend({ value: f.amount("Discount"), type: z.enum(["Amount", "Percent"]) }), async (ctx, i) => {
  await bookings.setDiscount(ctx, i.id, i);
  return { message: i.value ? "Discount applied" : "Discount removed", ...none };
});
export const outOfOrderAction = hotelAction([["Reservation", "add"]], z.object({ roomId: f.id, from: f.day("From Date"), to: f.day("To Date"), reason: f.text }), async (ctx, i) =>
  ({ message: `Room ${await rooms.setOutOfOrder(ctx, i)} is Out Of Order`, ...none }));
export const endOutOfOrderAction = hotelAction([["Reservation", "edit"]], byId, async (ctx, i) =>
  ({ message: `Room ${await rooms.endOutOfOrder(ctx, i.id, bookings.today(ctx))} is back in service`, ...none }));

// ----- money
export const addPaymentAction = hotelAction([["Payments", "add"]], byId.extend({ payment: f.payment }), async (ctx, i) => ({ message: `Payment added, receipt ${await payments.addPayment(ctx, i.id, i.payment)}`, ...none }));
export const addDepositAction = hotelAction([["Expenses", "add"]], f.deposit, async (ctx, i) => {
  await payments.addDeposit(ctx, i);
  return { message: "Deposit: saved", ...none };
});
export const addExpenseAction = hotelAction([["Expenses", "add"]], f.expense, async (ctx, i) => {
  await payments.addExpense(ctx, i);
  return { message: "Add Expenses: saved", ...none };
});

// ----- rooms and guests
export const saveRoomTypeAction = async (slug: string, i: { id: string | null; name: string; rate: string; rooms: string; seen?: { name: string; rate: number; rooms: string } }) =>
  (i.id ? editRoomType : addRoomType)(slug, i);
const roomType = z.object({ id: f.id.nullable(), name: z.string().max(80, "Room Type is too long"), rate: f.positive("Rate"), rooms: z.string().max(4000), seen: z.object({ name: z.string(), rate: z.number(), rooms: z.string() }).optional() });
const addRoomType = hotelAction([["Room Types", "add"]], roomType, async (ctx, i) => ({ message: `${await rooms.saveRoomType(ctx, null, i)}: saved`, ...none }));
const editRoomType = hotelAction([["Room Types", "edit"]], roomType, async (ctx, i) => ({ message: `${await rooms.saveRoomType(ctx, i.id, i, i.seen)}: saved`, ...none }));
export const deleteRoomTypeAction = hotelAction([["Room Types", "del"]], byId, async (ctx, i) => ({ message: `${await rooms.deleteRoomType(ctx, i.id)} deleted`, ...none }));
export const saveGuestAction = hotelAction([["Guests", "edit"]], byId.extend({ guest: f.guest.partial() }), async (ctx, i) => {
  await guests.saveGuest(ctx, i.id, i.guest);
  return { message: "Guest saved", ...none };
});
export const removeDuplicatesAction = hotelAction([["Guests", "edit"]], z.object({}), async (ctx) => ({ message: `${await guests.removeDuplicates(ctx)} duplicates removed`, ...none }));
export const uploadPhotoAction = async (slug: string, guestId: string, form: FormData) => {
  const file = form.get("file");
  return uploadPhoto(slug, { id: guestId, file: file as File });
};
const uploadPhoto = hotelAction([["Reservation", "edit"], ["Guests", "edit"]],
  byId.extend({ file: z.instanceof(File, { message: "Choose a picture" }).refine((x) => x.size <= 4 * 1024 * 1024, "The picture can be at most 4 MB") }),
  async (ctx, i) => {
    await guests.savePhoto(ctx, i.id, Buffer.from(await i.file.arrayBuffer()));
    return { message: "Photo Id uploaded", ...none };
  });

const csv = z.object({ csv: z.string().max(3_000_000, "The file is too large") });
function rows(text: string, columns: string[], max: number) {
  const list = csvRecords(text);
  if (!list.length) throw new UserError("The file has no rows");
  const missing = columns.filter((c) => !(c.toLowerCase() in list[0]));
  if (missing.length) throw new UserError(`The file needs these columns: ${missing.join(", ")}`);
  if (list.length > max) throw new UserError(`Upload at most ${max} rows at a time`);
  return list;
}
const check = <T,>(n: number, schema: z.ZodType<T>, value: unknown) => {
  const r = schema.safeParse(value);
  if (!r.success) throw new UserError(`Row ${n + 2}: ${r.error.issues[0].message}`);
  return r.data;
};
/** Excel shows a long number as 2.5E+11 and saves only that, so the real phone or ID is gone from the file. */
const whole = (n: number, label: string, v = "") => {
  if (/^\d([.,]\d+)?E\+\d+$/i.test(v)) throw new UserError(`Row ${n + 2}: Excel shortened the ${label} to ${v}. Set that column to Text in Excel and type it again`);
  return v;
};
export const uploadGuestsAction = hotelAction([["Guests", "edit"]], csv, async (ctx, i) => {
  const list = rows(i.csv, ["Name", "Phone"], 5000).map((r, n) => check(n, f.guest.refine((g) => g.name, "Name is required"), {
    name: r.name, phone: whole(n, "Phone", r.phone), email: r.email ?? "", dateOfBirth: "", gender: "", vip: false, country: r.country ?? "", state: "", city: r.city ?? "",
    zip: "", address: r.address ?? "", idType: r.identity ?? "", idNumber: whole(n, "Photo ID", r["photo id"]),
  }));
  return { message: `${await guests.importGuests(ctx, list)} guests uploaded`, ...none };
});
const empty = (v: unknown) => (v === "" ? null : v);
const csvDay = (label: string) => z.string().refine(isDay, `${label} must look like 2026-12-28`);
const bookingRow = z.object({
  name: z.string().min(1, "Customer Name is required").max(120), phone: z.string().max(40), email: z.union([z.literal(""), z.email("Email is not valid")]),
  roomType: z.string().min(1, "Category is required"), room: z.preprocess(empty, z.coerce.number("Room No. is not a number").int("Room No. is not a number").nullable()),
  checkIn: csvDay("CheckIn"), checkOut: csvDay("CheckOut"), rate: z.preprocess(empty, z.nullable(f.positive("Rate"))), pax: f.booking.shape.pax,
});
export const uploadBookingsAction = hotelAction([["Reservation", "add"]], csv.extend({ once: f.once }), async (ctx, i) => {
  const list = rows(i.csv, ["Customer Name", "CheckIn", "CheckOut", "Category"], 500).map((r, n) => check(n, bookingRow, {
    name: r["customer name"], phone: whole(n, "Phone", r.phone), email: r.email ?? "", roomType: r.category, room: r["room no."] ?? "",
    checkIn: r.checkin, checkOut: r.checkout, rate: (r.rate ?? "").replace(/,(?=\d{3}(\D|$))/g, ""), pax: r.guests || "1",
  }));
  return { message: `${await bookings.importBookings(ctx, list, i.once)} bookings uploaded`, ...none };
});
