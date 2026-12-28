import { expect } from "vitest";
import { ALL_PERMISSIONS } from "@/lib/permissions";
import { UserError } from "@/lib/result";
import * as admin from "@/server/services/superadmin";
import * as bookings from "@/server/services/bookings";
import * as rooms from "@/server/services/rooms";
import type { HotelContext } from "@/server/tenant";
import { addDays } from "@/lib/dates";

export const PASSWORD = "test-password";
let n = 0;
/** A new hotel with rooms 101-103 (Single, 1000) and 201 (Double, 2000). Each test file works in its own. */
export async function newHotel(name = "Test Hotel") {
  const slug = `t-${process.pid}-${Date.now()}-${++n}`, username = `admin.${slug}`;
  await admin.addHotel("superadmin", { name, slug, city: "", phone: "", currency: "ETB", timeZone: "Africa/Addis_Ababa", admin: "Admin", username, password: PASSWORD });
  const hotel = (await admin.findHotel(slug))!;
  const ctx: HotelContext = { hotel, permissions: ALL_PERMISSIONS, user: { id: "", username, name: "Admin", isSuperadmin: false } };
  await rooms.saveRoomType(ctx, null, { name: "Single", rate: 1000, rooms: "101-103" });
  await rooms.saveRoomType(ctx, null, { name: "Double", rate: 2000, rooms: "201" });
  const types = await rooms.listRoomTypes(ctx), today = bookings.today(ctx);
  const room = (no: number) => types.flatMap((t) => t.rooms.map((r) => ({ ...r, typeId: t.id }))).find((r) => r.number === no)!;
  /** Days count from today: stay(101, 0, 2) is two nights from today. */
  const stay = (no: number | null, from: number, to: number, more: Partial<bookings.BookingInput> & { name?: string; phone?: string } = {}): bookings.BookingInput => {
    const { name = "Abel Test", phone = "", ...rest } = more;
    return {
      checkIn: addDays(today, from), checkOut: addDays(today, to), roomTypeId: no ? room(no).typeId : types[0].id, roomId: no ? room(no).id : null, rate: 1000, pax: 1,
      mealPlan: "CP", segment: "Walk-in", paymentMode: "Pay at Hotel", billTo: "", specialRequest: "", complimentary: false, extraGuests: [], guest: bookings.blankGuest(name, phone), ...rest,
    };
  };
  const book = (...a: Parameters<typeof stay>) => bookings.createBooking(ctx, stay(...a));
  const get = async (id: string) => (await bookings.bookingDetail(ctx, id)).booking;
  return { ctx, hotel, username, types, today, room, stay, book, get, day: (i: number) => addDays(today, i) };
}
export type TestHotel = Awaited<ReturnType<typeof newHotel>>;

/** The work must fail with a message for the person, not with a crash. */
export async function refused(work: Promise<unknown>, message: string | RegExp) {
  const e = await work.then(() => null, (x: unknown) => x);
  expect(e).toBeInstanceOf(UserError);
  expect((e as Error).message).toMatch(message);
}
export const cash = (amount: number) => ({ type: "Cash" as const, amount, details: "", comments: "" });
