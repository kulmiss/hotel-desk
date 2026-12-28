// Fills an EMPTY database with made-up hotels, to try the system. Never for a real database.
// Every sample username gets the password in DEMO_PASSWORD, or a random one that is printed.
import { randomBytes } from "node:crypto";
import { db } from "../src/server/db";
import { inHotel, type HotelContext } from "../src/server/tenant";
import * as admin from "../src/server/services/superadmin";
import * as rooms from "../src/server/services/rooms";
import * as bookings from "../src/server/services/bookings";
import * as payments from "../src/server/services/payments";
import { addDays } from "../src/lib/dates";
import { ALL_PERMISSIONS } from "../src/lib/permissions";
import { EXPENSE_CATEGORIES, PAYMENT_TYPES } from "../src/config/app";

if (process.env.NODE_ENV === "production") throw new Error("Sample data is not for production");
const [{ n }] = await db()<{ n: number }[]>`select count(*)::int as n from hotels`;
if (n) throw new Error("This database already has hotels, so no sample data was added");

const password = process.env.DEMO_PASSWORD || randomBytes(6).toString("base64url");
// the same "random" numbers every time, so everyone sees the same sample
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), pick = <T,>(list: readonly T[]) => list[Math.floor(rnd() * list.length)], int = (a: number, z: number) => a + Math.floor(rnd() * (z - a + 1));
const FIRST = "Abel Bethel Dawit Eden Fikru Genet Hirut Ilyas Kalkidan Liya Meron Nahom Rahel Samuel Tigist Yonas Zahra Warsame Sagal Bilal".split(" "), LAST = "Alemu Bekele Desta Girma Haile Kebede Lemma Tadesse Worku Abera Elmi Barre Gedi".split(" ");
const person = () => { const f = int(0, 19), l = int(0, 12); return { name: `${FIRST[f]} ${LAST[l]}`.toUpperCase(), phone: `0900555${String(f * 13 + l).padStart(3, "0")}` }; };

const HOTELS = [
  { name: "Juba Hotel", slug: "juba-hotel", city: "Addisababa", currency: "ETB", days: 200, types: [["Single cheap Room", 1000, "805, 806"], ["Single Discount Room", 1500, "801-804, 807"], ["Single Room", 2500, "202-204, 302-304, 402-404, 502-504, 602-604, 702-704"], ["VIP Room", 4500, "201, 301, 401, 501, 601, 701"], ["Double Room", 3800, "205, 305, 405, 505, 605, 705"], ["Family Room", 6000, "901"]],
    staff: [["Hana Alemu", "hana.juba", "Hotel Admin"], ["Abel Kebede", "abel.juba", "Reception"], ["Samuel Worku", "samuel.juba", "Accountant"], ["Bilal Barre", "bilal.juba", "Manager"]] },
  { name: "Garden Inn", slug: "garden-inn", city: "Adama", currency: "USD", days: 40, types: [["Single Room", 40, "101-106"], ["Double Room", 56, "201-204"]], staff: [["Meron Haile", "meron.garden", "Hotel Admin"]] },
] as const;

const roles = await admin.listRoles();
for (const h of HOTELS) {
  const [first, ...staff] = h.staff;
  await admin.addHotel("superadmin", { ...h, phone: "0900555300", timeZone: "Africa/Addis_Ababa", admin: first[0], username: first[1], password });
  const hotel = (await admin.findHotel(h.slug))!;
  for (const [name, username, role] of staff) await admin.saveUser("superadmin", null, { name, username, password, phone: "0900555201", hotelId: hotel.id, roleId: roles.find((r) => r.name === role)!.id, status: "Active" });
  const ctx: HotelContext = { hotel, permissions: ALL_PERMISSIONS, user: { id: "", username: h.staff[Math.min(1, h.staff.length - 1)][1], name: "", isSuperadmin: false } };
  for (const [name, rate, list] of h.types) await rooms.saveRoomType(ctx, null, { name, rate, rooms: list });
  const today = bookings.today(ctx), types = await rooms.listRoomTypes(ctx);

  for (const t of types) for (const r of t.rooms) {
    // one stay after another in each room, from the past into the next few days
    let busy = false;
    for (let day = addDays(today, -h.days + int(0, 4)); day < addDays(today, 6);) {
      const checkIn = day, checkOut = addDays(day, pick([1, 1, 1, 2, 2, 3, 4])), g = person();
      day = addDays(checkOut, pick([0, 0, 1, 1, 2, 3]));
      const id = await bookings.createBooking(ctx, {
        checkIn, checkOut, roomTypeId: t.id, roomId: r.id, rate: t.rate, pax: int(1, 2), mealPlan: pick(["CP", "CP", "CP", "EP", "MAP"]), segment: pick(["Walk-in", "Walk-in", "Phone"]), paymentMode: "Pay at Hotel",
        billTo: "", specialRequest: "", complimentary: false, extraGuests: [], guest: { ...bookings.blankGuest(g.name, g.phone), country: "Ethiopia", idType: "National ID" },
      });
      const past = checkOut <= today && !(checkOut === today && rnd() < 0.5), started = !busy && (checkIn < today || (checkIn === today && rnd() < 0.5)), lead = pick([0, 0, 0, 1, 2, 7]);
      if (started && !past) busy = true;
      await inHotel(ctx, async (tx) => {
        const at = (d: string, hour: number) => tx`least(now(), (${d}::date + ${`${hour}:${int(10, 59)}`}::time) at time zone ${hotel.timeZone})`;
        await tx`update bookings set booked_at = ${at(addDays(checkIn, -lead), int(8, 20))} where id = ${id}`;
        if (rnd() < 0.05 && !started) return tx`update bookings set status = 'Cancelled', room_id = null where id = ${id}`;
        if (!started) return;
        const b = await bookings.getBooking(tx, id);
        await tx`update bookings set status = ${past ? "Checked out" : "Checked in"}, charged_nights = ${past ? b.nights : null}, checked_in_at = ${at(checkIn, 14)}, checked_out_at = ${past ? at(checkOut, 10) : null} where id = ${id}`;
        if (past || rnd() < 0.4) {
          await payments.addPaymentIn(tx, ctx, b, { type: pick(PAYMENT_TYPES), amount: past ? b.balance : t.rate, details: "", comments: "" });
        }
      });
    }
  }
  for (let i = 0; i < 25; i++) await payments.addExpense(ctx, { category: pick(EXPENSE_CATEGORIES), date: addDays(today, -int(0, 40)), type: pick(PAYMENT_TYPES), amount: h.currency === "ETB" ? int(8, 70) * 100 : int(10, 90), invoiceNo: `INV-${880 + i}`, details: "Sample" });
  const free = await bookings.availableRooms(ctx, { typeId: types.at(-2)!.id, from: today, to: addDays(today, 1), skipBooking: null });
  if (free[0]) await rooms.setOutOfOrder(ctx, { roomId: free[0].id, from: today, to: addDays(today, 1), reason: "Water heater repair" });
  // payments were all written just now, so move each one to the day its guest left
  await db()`update payments p set paid_at = least(now(), coalesce(b.checked_out_at, b.checked_in_at)) from bookings b where b.id = p.booking_id and p.hotel_id = ${hotel.id}`;
  console.log(`${h.name}: ${h.staff.map((s) => s[1]).join(", ")}`);
}
console.log(`Password for all of them: ${password}`);
await db().end();
