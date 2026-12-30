import type { Tx } from "../db";
import { inHotel, type HotelContext } from "../tenant";
import { logHotel } from "../log";
import { findOrAddGuest, guestColumns, type GuestInput } from "./guests";
import { freeRooms, maintenanceBetween, roomTypes, takeRoom } from "./rooms";
import { addPaymentIn, type PaymentInput } from "./payments";
import { addDays, dayIn, daysBetween, showDay } from "@/lib/dates";
import { money, round2 } from "@/lib/money";
import { UserError } from "@/lib/result";
import { lateNights, type Booking, type BookingDetail, type Guest, type Payment, type Service } from "@/lib/types";

export type BookingInput = {
  checkIn: string; checkOut: string; roomTypeId: string; roomId: string | null;
  rate: number; pax: number; mealPlan: string; segment: string; paymentMode: string;
  billTo: string; specialRequest: string; complimentary: boolean; guest: GuestInput;
  extraGuests: { name: string; idNumber: string }[];
};
export const today = (ctx: HotelContext) => dayIn(ctx.hotel.timeZone);
/** The first moment of a hotel day, for comparing with timestamps. */
export const startOf = (tx: Tx, ctx: HotelContext, day: string) => tx`(${day}::date::timestamp at time zone ${ctx.hotel.timeZone})`;

export async function getBooking(tx: Tx, id: string): Promise<Booking> {
  const [b] = await tx<Booking[]>`select * from booking_rows where id = ${id}`;
  if (!b) throw new UserError("This booking no longer exists");
  return b;
}
/** Locks the booking, so two people cannot change it at the same moment. */
async function lockBooking(tx: Tx, id: string) {
  await tx`select 1 from bookings where id = ${id} for update`;
  return getBooking(tx, id);
}

export const bookingDetail = (ctx: HotelContext, id: string): Promise<BookingDetail> => inHotel(ctx, async (tx) => {
  const booking = await getBooking(tx, id);
  const [guest] = await tx<BookingDetail["guest"][]>`
    select ${tx([...guestColumns])}, exists (select 1 from guest_photos p where p.guest_id = guests.id) as has_photo
    from guests where id = ${booking.guestId}`;
  return {
    booking, guest,
    services: await tx<Service[]>`select id, service_date, name, qty, amount from booking_services where booking_id = ${id} order by service_date, created_at, id`,
    payments: await tx<Payment[]>`select * from payments where booking_id = ${id} order by paid_at, receipt_no`,
    extraGuests: await tx`select id, name, id_number from booking_guests where booking_id = ${id} order by name, id`,
  } as BookingDetail;
});

function checkDates(i: { checkIn: string; checkOut: string }) {
  const n = daysBetween(i.checkIn, i.checkOut);
  if (n < 1) throw new UserError("Check-Out Date must be after Check-In Date");
  if (n > 365) throw new UserError("A stay can be at most 365 nights");
}
async function checkRoomType(tx: Tx, typeId: string) {
  const [t] = await tx<{ id: string; name: string; rate: number }[]>`select id, name, rate from room_types where id = ${typeId}`;
  if (!t) throw new UserError("Choose a Room Type");
  return t;
}
/** Takes the room for these dates, and makes sure it belongs to the chosen type. */
async function takeRoomOf(tx: Tx, i: { roomId: string; roomTypeId: string; checkIn: string; checkOut: string }, skip?: string) {
  const room = await takeRoom(tx, i.roomId, i.checkIn, i.checkOut, { skipBooking: skip });
  if (room.roomTypeId !== i.roomTypeId) throw new UserError(`Room ${room.number} is a ${room.roomType}`);
}

async function nextNumbers(tx: Tx, ctx: HotelContext, n: number) {
  const [{ bookingNo }] = await tx<{ bookingNo: number }[]>`update hotel_counters set booking_no = booking_no + ${n} returning booking_no`;
  const initials = ctx.hotel.name.split(/\s+/).map((w) => w[0]).join("").replace(/[^a-z0-9]/gi, "").slice(0, 3).toUpperCase() || "H";
  return Array.from({ length: n }, (_, i) => {
    const no = String(bookingNo - n + i + 1).padStart(5, "0");
    return { ref: `HD-${no}`, folioNo: `${today(ctx).slice(0, 4)}/${initials}-FOL-${no}` };
  });
}

type NewRow = Omit<BookingInput, "guest" | "extraGuests"> & { guestId: string; id?: string };
/** The same window sent again, because the first answer was lost on the way. "once" is the id of its (first) booking. */
async function madeBefore(tx: Tx, once: string | undefined, now: Partial<Booking>) {
  const [b] = once ? await tx<Booking[]>`select * from booking_rows where id = ${once}` : [];
  // what was changed for the second try must not be lost silently
  if (b && (Object.keys(now) as (keyof Booking)[]).some((k) => b[k] !== now[k])) throw new UserError(`This was already saved as ${b.ref}. Close this window and change it there`);
  return !!b;
}
async function insertBookings(tx: Tx, ctx: HotelContext, rows: NewRow[], action: string) {
  const numbers = await nextNumbers(tx, ctx, rows.length), ids: string[] = [];
  for (const [i, r] of rows.entries()) {
    const [{ id }] = await tx<{ id: string }[]>`insert into bookings ${tx({
      ...r, ...numbers[i], hotelId: ctx.hotel.id, status: r.roomId ? "Assigned" : "Unassigned", bookedBy: ctx.user.username,
    })} returning id`;
    const b = await getBooking(tx, id);
    await logHotel(tx, ctx, action, `${b.roomType}, ${showDay(b.checkIn)} to ${showDay(b.checkOut)}`, { booking: b });
    ids.push(id);
  }
  return ids;
}

export async function createBooking(ctx: HotelContext, { guest, extraGuests, ...i }: BookingInput, once?: string) {
  if (!guest.name.trim()) throw new UserError("Name is required");
  checkDates(i);
  return inHotel(ctx, async (tx) => {
    if (await madeBefore(tx, once, { checkIn: i.checkIn, checkOut: i.checkOut, roomTypeId: i.roomTypeId, roomId: i.roomId, rate: i.rate, guestName: guest.name.trim() })) return once!;
    await checkRoomType(tx, i.roomTypeId);
    if (i.roomId) await takeRoomOf(tx, { ...i, roomId: i.roomId });
    const guestId = await findOrAddGuest(tx, ctx, { ...guest, name: guest.name.trim() });
    const [id] = await insertBookings(tx, ctx, [{ ...i, ...(once ? { id: once } : {}), guestId, billTo: i.billTo.trim() || guest.name.trim() }], i.complimentary ? "Complimentary" : "New Booking");
    await saveExtraGuests(tx, ctx, id, extraGuests);
    return id;
  });
}

async function saveExtraGuests(tx: Tx, ctx: HotelContext, bookingId: string, list: BookingInput["extraGuests"]) {
  await tx`delete from booking_guests where booking_id = ${bookingId}`;
  for (const g of list.filter((g) => g.name.trim())) {
    await tx`insert into booking_guests ${tx({ hotelId: ctx.hotel.id, bookingId, name: g.name.trim(), idNumber: g.idNumber.trim() })}`;
  }
}

/** Several rooms for one name: Multi Booking and Groups. */
export async function createMany(ctx: HotelContext, i: { kind: "Multi Booking" | "Groups"; name: string; phone: string; roomTypeId: string; rooms: number; checkIn: string; checkOut: string; once?: string }) {
  if (!i.name.trim()) throw new UserError("Name is required");
  checkDates(i);
  return inHotel(ctx, async (tx) => {
    const type = await checkRoomType(tx, i.roomTypeId);
    await tx`select 1 from rooms where room_type_id = ${type.id} and active order by number for update`;
    if (await madeBefore(tx, i.once, { checkIn: i.checkIn, checkOut: i.checkOut, roomTypeId: type.id, guestName: i.name.trim() })) {
      // rooms that were booked together have the same moment
      const [{ made }] = await tx<{ made: number }[]>`select count(*)::int as made from bookings b join bookings one on one.id = ${i.once!} and one.booked_at = b.booked_at and one.booked_by = b.booked_by`;
      if (made !== i.rooms) throw new UserError(`${made} rooms were already reserved from this window. Close it and check before you reserve more`);
      return made;
    }
    const busy = new Set((await tx<{ roomId: string }[]>`select room_id from bookings where status = 'Checked in'`).map((b) => b.roomId));
    // rooms where a guest still has to leave come last
    const free = [...(await freeRooms(tx, i.checkIn, i.checkOut, { typeId: type.id }))].sort((a, b) => +busy.has(a.id) - +busy.has(b.id));
    if (free.length < i.rooms) throw new UserError(`Only ${free.length} rooms are available`);
    const guestId = await findOrAddGuest(tx, ctx, blankGuest(i.name.trim(), i.phone.trim()));
    await insertBookings(tx, ctx, free.slice(0, i.rooms).map((r, n) => ({
      ...(n === 0 && i.once ? { id: i.once } : {}),
      checkIn: i.checkIn, checkOut: i.checkOut, roomTypeId: type.id, roomId: r.id, rate: type.rate, pax: 1, guestId,
      mealPlan: "CP", segment: i.kind === "Groups" ? "Group" : "Walk-in", paymentMode: "Pay at Hotel",
      billTo: i.name.trim(), specialRequest: "", complimentary: false,
    })), i.kind);
    return i.rooms;
  });
}
export const blankGuest = (name: string, phone = "", email = ""): GuestInput => ({
  name, phone, email, dateOfBirth: null, gender: "", vip: false, country: "", state: "", city: "", zip: "", address: "", idType: "", idNumber: "",
});

export async function importBookings(ctx: HotelContext, rows: { name: string; phone: string; email: string; roomType: string; room: number | null; checkIn: string; checkOut: string; rate: number | null; pax: number }[], once?: string) {
  return inHotel(ctx, async (tx) => {
    if (await madeBefore(tx, once, {})) return rows.length;
    const types = await roomTypes(tx);
    for (const [n, r] of rows.entries()) {
      const at = `Row ${n + 2}: `;
      try {
        checkDates(r);
        const type = types.find((t) => t.name.toLowerCase() === r.roomType.toLowerCase());
        if (!type) throw new UserError(`"${r.roomType}" is not a Room Type here`);
        const roomId = r.room ? type.rooms.find((x) => x.number === r.room)?.id : null;
        if (roomId === undefined) throw new UserError(`Room ${r.room} is not a ${type.name}`);
        if (roomId) await takeRoom(tx, roomId, r.checkIn, r.checkOut);
        const guestId = await findOrAddGuest(tx, ctx, blankGuest(r.name, r.phone, r.email));
        await insertBookings(tx, ctx, [{
          ...(n === 0 && once ? { id: once } : {}),
          checkIn: r.checkIn, checkOut: r.checkOut, roomTypeId: type.id, roomId, rate: r.rate ?? type.rate, pax: r.pax, guestId,
          mealPlan: "CP", segment: "Walk-in", paymentMode: "Pay at Hotel", billTo: r.name, specialRequest: "", complimentary: false,
        }], "New Booking");
      } catch (e) {
        // one wrong row stops the whole file, so nothing is half uploaded
        throw e instanceof UserError ? new UserError(at + e.message) : e;
      }
    }
    return rows.length;
  });
}

const refuseClosed = (b: Booking) => {
  if (["Cancelled", "No Show"].includes(b.status)) throw new UserError(`This booking is marked ${b.status}`);
};
/** After a change that can make the bill smaller. */
async function checkBill(tx: Tx, id: string) {
  // a discount above the bill would also swallow services that are added later
  await tx`update bookings b set discount = r.room_amount + r.services from booking_rows r
    where b.id = ${id} and r.id = b.id and b.discount > r.room_amount + r.services`;
  const b = await getBooking(tx, id);
  if (b.balance < 0) throw new UserError(`The guest already paid ${money(b.paid)}, which is more than the new total`);
}

/** What the edit window showed when it was opened. */
export type Seen = Pick<BookingInput, "checkIn" | "checkOut" | "roomTypeId" | "roomId" | "rate">;
/** The other fields as they were when the edit window was opened. */
export type Was = Pick<BookingInput, "pax" | "mealPlan" | "segment" | "paymentMode" | "billTo" | "specialRequest" | "guest" | "extraGuests">;
/** A field that this person did not touch keeps what another person saved meanwhile. */
const keepNew = <T extends object>(mine: T, was: Partial<T>, now: Partial<T>): T =>
  Object.fromEntries(Object.entries(mine).map(([k, v]) => [k, k in was && k in now && was[k as keyof T] === v ? now[k as keyof T] : v])) as T;

export async function editBooking(ctx: HotelContext, id: string, input: BookingInput, seen?: Seen, was?: Was) {
  if (!input.guest.name.trim()) throw new UserError("Name is required");
  await inHotel(ctx, async (tx) => {
    const old = await lockBooking(tx, id);
    refuseClosed(old);
    const { guest: typed, extraGuests, ...rest } = input;
    let i = rest, guest = typed;
    if (was) {
      const { guest: wasGuest, ...wasRest } = was;
      const [now] = await tx<Guest[]>`select ${tx([...guestColumns])} from guests where id = ${old.guestId} for update`;
      i = keepNew(rest, wasRest, old);
      guest = keepNew(typed, wasGuest, now);
    }
    const name = guest.name.trim();
    const here = old.status === "Checked in", gone = old.status === "Checked out";
    // a guest in the house keeps the room and arrival day; Exchange Room moves them
    const fixed = here || gone ? { checkIn: old.checkIn, roomTypeId: old.roomTypeId, roomId: old.roomId } : {};
    const next = { ...i, ...fixed, ...(gone ? { checkOut: old.checkOut } : {}), complimentary: old.complimentary };
    // saving an old window would silently undo what another person changed meanwhile
    const stale = seen && (Object.keys(seen) as (keyof Seen)[]).some((k) => !(k in fixed) && seen[k] !== old[k]);
    if (stale) throw new UserError("Someone else changed this booking. Close this window and open it again");
    if (!gone) checkDates(next);
    if (!here && !gone) await checkRoomType(tx, next.roomTypeId);
    const moved = next.roomId !== old.roomId || next.checkIn !== old.checkIn || next.checkOut !== old.checkOut;
    if (next.roomId && !gone && moved) {
      if (here) await takeRoom(tx, next.roomId, next.checkIn, next.checkOut, { skipBooking: id, since: today(ctx) });
      else await takeRoomOf(tx, { ...next, roomId: next.roomId }, id);
    } else if (next.roomId && !here && !gone && next.roomTypeId !== old.roomTypeId) {
      throw new UserError("Choose a Room No of the new Room Type");
    }

    // another name on a guest with other bookings is another person, so their history stays
    let guestId = old.guestId;
    const [{ others }] = await tx<{ others: number }[]>`select count(*)::int as others from bookings where guest_id = ${guestId} and id <> ${id}`;
    const another = others > 0 && name.toLowerCase() !== old.guestName.toLowerCase();
    // Bill To starts as the guest's name, so it follows a corrected name. For another person, such as one guest of a group, it stays
    const billTo = !another && i.billTo === old.billTo && old.billTo === old.guestName ? name : i.billTo.trim() || name;
    if (another) guestId = await findOrAddGuest(tx, ctx, { ...guest, name });
    else await tx`update guests set ${tx({ ...guest, name })} where id = ${guestId}`;

    await tx`update bookings set ${tx({
      ...next, guestId, billTo, status: here || gone ? old.status : next.roomId ? "Assigned" : "Unassigned",
    })} where id = ${id}`;
    if (JSON.stringify(extraGuests) !== JSON.stringify(was?.extraGuests)) await saveExtraGuests(tx, ctx, id, extraGuests);
    await checkBill(tx, id);
    const b = await getBooking(tx, id), changes = [
      old.checkIn !== b.checkIn || old.checkOut !== b.checkOut ? `Dates ${showDay(old.checkIn)}-${showDay(old.checkOut)} to ${showDay(b.checkIn)}-${showDay(b.checkOut)}` : "",
      old.rate !== b.rate ? `Rate ${money(old.rate)} to ${money(b.rate)}` : "",
      old.roomNo !== b.roomNo ? `Room ${old.roomNo ?? "-"} to ${b.roomNo ?? "-"}` : "",
      old.guestName !== b.guestName ? `Name ${old.guestName} to ${b.guestName}` : "",
    ].filter(Boolean);
    await logHotel(tx, ctx, "Edit Booking", changes.join(", ") || "Booking details changed", { booking: b });
  });
}

export async function checkIn(ctx: HotelContext, id: string) {
  return inHotel(ctx, async (tx) => {
    const b = await lockBooking(tx, id), now = today(ctx);
    if (b.status === "Unassigned") throw new UserError("Choose a Room No first");
    if (b.status !== "Assigned") throw new UserError(`This booking is ${b.status}`);
    if (b.checkIn > now) throw new UserError(`Check-In Date is ${showDay(b.checkIn)}`);
    // a guest who arrives after midnight may still sleep until the Check-Out Date
    if (b.checkOut < now) throw new UserError(`Check-Out Date was ${showDay(b.checkOut)}. Edit the dates first`);
    const [other] = await tx<{ guestName: string }[]>`select guest_name from booking_rows where room_id = ${b.roomId} and status = 'Checked in'`;
    if (other) throw new UserError(`Room ${b.roomNo} still has ${other.guestName}. Check them out first`);
    await tx`update bookings set status = 'Checked in', checked_in_at = now() where id = ${id}`;
    await logHotel(tx, ctx, "Check in", `Checked in to room ${b.roomNo}`, { booking: b });
    return b.guestName;
  });
}

/** Checks out, after taking the last payment if there is one. */
export async function checkOut(ctx: HotelContext, id: string, payment?: PaymentInput) {
  return inHotel(ctx, async (tx) => {
    let b = await lockBooking(tx, id);
    if (b.status !== "Checked in") throw new UserError(`This booking is ${b.status}`);
    if (payment) {
      if (payment.amount < b.balance) throw new UserError("Pay the full balance to check out");
      await addPaymentIn(tx, ctx, b, payment);
      b = await getBooking(tx, id);
    }
    if (b.balance > 0) throw new UserError(`Pay the balance of ${money(b.balance, ctx.hotel.currency)} first`);
    // leaving early frees the room today, but the booked nights stay on the invoice; b.nights already has every late night
    const now = today(ctx), out = now > b.checkIn ? now : b.checkIn;
    await tx`update bookings set status = 'Checked out', check_out = ${out}, charged_nights = ${b.nights}, checked_out_at = now() where id = ${id}`;
    const late = lateNights(b, now);
    await logHotel(tx, ctx, "Check out", `Checked out of room ${b.roomNo}${late ? `, ${late} late ${late === 1 ? "night" : "nights"} charged` : ""}`, { booking: b });
    return b.guestName;
  });
}

export async function closeBooking(ctx: HotelContext, id: string, status: "Cancelled" | "No Show", comments: string) {
  await inHotel(ctx, async (tx) => {
    const b = await lockBooking(tx, id);
    if (!["Assigned", "Unassigned"].includes(b.status)) throw new UserError(`This booking is ${b.status}`);
    if (status === "No Show" && b.checkIn > today(ctx)) throw new UserError(`Check-In Date is ${showDay(b.checkIn)}. Use Cancel booking instead`);
    await tx`update bookings set status = ${status}, room_id = null where id = ${id}`;
    await logHotel(tx, ctx, status, comments.trim() || `Booking marked ${status}`, { booking: b });
  });
}

/** Free rooms a booking can move to. */
export const exchangeOptions = (ctx: HotelContext, id: string) => inHotel(ctx, async (tx) => {
  const b = await getBooking(tx, id);
  const free = await freeRooms(tx, b.checkIn, stayEnd(b, today(ctx)), { skipBooking: id, since: sinceOf(b, today(ctx)) });
  return free.filter((r) => r.id !== b.roomId);
});
/** A guest who is late to leave needs the new room for tonight too. */
const stayEnd = (b: Booking, now: string) => (b.status === "Checked in" && b.checkOut <= now ? addDays(now, 1) : b.checkOut);
const sinceOf = (b: Booking, now: string) => (b.status === "Checked in" ? now : b.checkIn);

export async function exchangeRoom(ctx: HotelContext, id: string, roomId: string) {
  return inHotel(ctx, async (tx) => {
    const b = await lockBooking(tx, id);
    if (!["Assigned", "Checked in"].includes(b.status)) throw new UserError(`This booking is ${b.status}`);
    if (roomId === b.roomId) throw new UserError("Choose another room");
    const room = await takeRoom(tx, roomId, b.checkIn, stayEnd(b, today(ctx)), { skipBooking: id, since: sinceOf(b, today(ctx)) });
    const [other] = b.status === "Checked in" ? await tx<{ guestName: string }[]>`select guest_name from booking_rows where room_id = ${roomId} and status = 'Checked in'` : [];
    if (other) throw new UserError(`Room ${room.number} still has ${other.guestName}`);
    await tx`update bookings set room_id = ${roomId}, room_type_id = ${room.roomTypeId} where id = ${id}`;
    await logHotel(tx, ctx, "Exchange Room", `Room ${b.roomNo} to ${room.number}`, { booking: { ...b, roomNo: room.number } });
    return room.number;
  });
}

export const availableRooms = (ctx: HotelContext, i: { typeId: string; from: string; to: string; skipBooking: string | null }) =>
  inHotel(ctx, (tx) => freeRooms(tx, i.from, i.to, i));

export async function addService(ctx: HotelContext, id: string, { once, ...i }: { name: string; qty: number; amount: number; once?: string }) {
  await inHotel(ctx, async (tx) => {
    const b = await lockBooking(tx, id);
    if (!["Checked in", "Checked out"].includes(b.status)) throw new UserError("Services can be added after Check in");
    const [saved] = once ? await tx<Service[]>`select * from booking_services where id = ${once}` : [];
    if (saved && (saved.name !== i.name || saved.qty !== i.qty || saved.amount !== i.amount)) throw new UserError(`${saved.name} x ${saved.qty} was already saved from this window. Close it and check before you add more`);
    if (saved) return;
    await tx`insert into booking_services ${tx({ ...i, ...(once ? { id: once } : {}), hotelId: ctx.hotel.id, bookingId: id, serviceDate: today(ctx) })}`;
    await logHotel(tx, ctx, "Add Service", `${i.name} x ${i.qty}, ${money(i.amount * i.qty)}`, { booking: b });
  });
}
export async function deleteService(ctx: HotelContext, id: string, serviceId: string) {
  await inHotel(ctx, async (tx) => {
    const b = await lockBooking(tx, id);
    const [s] = await tx<Service[]>`delete from booking_services where id = ${serviceId} and booking_id = ${id} returning name, qty, amount`;
    if (!s) throw new UserError("This service was already deleted");
    await checkBill(tx, id);
    await logHotel(tx, ctx, "Delete Service", `${s.name} x ${s.qty}, ${money(s.amount * s.qty)}`, { booking: b });
  });
}

export async function setDiscount(ctx: HotelContext, id: string, i: { value: number; type: "Amount" | "Percent" }) {
  await inHotel(ctx, async (tx) => {
    const b = await lockBooking(tx, id);
    refuseClosed(b);
    const gross = round2(b.roomAmount + b.services), discount = round2(i.type === "Percent" ? (gross * i.value) / 100 : i.value);
    if (discount < 0 || discount > round2(gross - b.paid)) throw new UserError("Discount must be more than 0 and not above the balance");
    await tx`update bookings set discount = ${discount} where id = ${id}`;
    await logHotel(tx, ctx, "Discount", discount ? money(discount, ctx.hotel.currency) : "Discount removed", { booking: b });
  });
}

/** Everything the calendar needs for the days it shows. */
export const calendar = (ctx: HotelContext, from: string, to: string) => inHotel(ctx, async (tx) => ({
  types: await roomTypes(tx),
  bookings: await tx<Booking[]>`select * from booking_rows where status in ('Assigned', 'Checked in', 'Checked out')
    and check_in <= ${to} and (check_out >= ${from} or status = 'Checked in') order by check_in, checked_in_at, ref`,
  maintenance: await maintenanceBetween(tx, from, to),
}));

export const FILTERS = { "Booking Date": "booked", "Checkin Date": "check_in", "Checkout Date": "check_out" } as const;
export type DateFilter = keyof typeof FILTERS;
export function dateFilter(tx: Tx, ctx: HotelContext, by: DateFilter, from: string, to: string) {
  if (by === "Booking Date") return tx`booked_at >= ${startOf(tx, ctx, from)} and booked_at < ${startOf(tx, ctx, addDays(to, 1))}`;
  return tx`${tx(FILTERS[by])} between ${from} and ${to}`;
}
export const listBookings = (ctx: HotelContext, i: { from: string; to: string; by: DateFilter; cancelled: boolean }) => inHotel(ctx, (tx) => tx<Booking[]>`
  select * from booking_rows where ${dateFilter(tx, ctx, i.by, i.from, i.to)}
    and status ${i.cancelled ? tx`= 'Cancelled'` : tx`<> 'Cancelled'`} order by booked_at desc, ref desc`);
