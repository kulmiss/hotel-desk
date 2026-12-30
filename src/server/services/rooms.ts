import type { Tx } from "../db";
import { inHotel, type HotelContext } from "../tenant";
import { logHotel } from "../log";
import { parseRooms, showRooms } from "@/lib/rooms";
import { daysBetween, showDay } from "@/lib/dates";
import { UserError } from "@/lib/result";
import type { Maintenance, RoomType } from "@/lib/types";

export const roomTypes = (tx: Tx) => tx<RoomType[]>`
  select t.id, t.name, t.rate, coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'number', r.number) order by r.number)
    filter (where r.id is not null), '[]') as rooms
  from room_types t left join rooms r on r.room_type_id = t.id and r.active
  group by t.id order by t.rate, t.name`;
export const listRoomTypes = (ctx: HotelContext) => inHotel(ctx, roomTypes);

export const maintenanceBetween = (tx: Tx, from: string, to: string) => tx<Maintenance[]>`
  select m.id, m.room_id, r.number as room_no, t.name as room_type, m.from_date, m.to_date, m.reason
  from maintenance m join rooms r on r.id = m.room_id join room_types t on t.id = r.room_type_id
  where m.from_date <= ${to} and m.to_date > ${from} order by m.from_date, r.number`;

/**
 * Rooms with no booking and no maintenance on any night from "from" up to "to". For a guest who is
 * already in the hotel, "since" is today: who left or what was repaired before it does not matter.
 */
export const freeRooms = (tx: Tx, from: string, to: string, o: { typeId?: string; skipBooking?: string | null; since?: string } = {}) =>
  tx<{ id: string; number: number; roomTypeId: string; roomType: string }[]>`
  select r.id, r.number, r.room_type_id, t.name as room_type from rooms r join room_types t on t.id = r.room_type_id
  where r.active ${o.typeId ? tx`and r.room_type_id = ${o.typeId}` : tx``}
    and not exists (select 1 from bookings b where b.room_id = r.id and b.status in ('Assigned', 'Checked in')
      and b.check_in < ${to} and (b.check_out > ${from} or (b.status = 'Checked in'
        and (select (now() at time zone time_zone)::date from hotels where id = b.hotel_id) > ${o.since ?? from})) ${o.skipBooking ? tx`and b.id <> ${o.skipBooking}` : tx``})
    and not exists (select 1 from bookings b where b.room_id = r.id and b.status = 'Checked out'
      and b.check_in < ${to} and b.check_out > ${o.since ?? from})
    and not exists (select 1 from maintenance m where m.room_id = r.id and m.from_date < ${to} and m.to_date > ${o.since ?? from})
  order by r.number`;

/** Locks the room, so nobody else can book it until this transaction ends, and checks that it is free. */
export async function takeRoom(tx: Tx, roomId: string, from: string, to: string, o: { skipBooking?: string | null; since?: string } = {}) {
  const [room] = await tx<{ number: number }[]>`select number from rooms where id = ${roomId} and active for update`;
  if (!room) throw new UserError("This room no longer exists");
  const free = (await freeRooms(tx, from, to, o)).find((r) => r.id === roomId);
  if (!free) throw new UserError(`Room ${room.number} is not available for these dates`);
  return free;
}

/** "seen" is what the window showed when it was opened. */
export async function saveRoomType(ctx: HotelContext, id: string | null, i: { name: string; rate: number; rooms: string }, seen?: { name: string; rate: number; rooms: string }) {
  const name = i.name.trim(), numbers = parseRooms(i.rooms);
  if (!name) throw new UserError("Room Type is required");
  if (!(i.rate > 0)) throw new UserError("Enter a Rate");
  if (!numbers) throw new UserError("Enter room numbers like 101-110, 201");
  if (numbers.length > 500) throw new UserError("A Room Type can have at most 500 rooms");
  await inHotel(ctx, async (tx) => {
    if (id && seen) {
      await tx`select 1 from room_types where id = ${id} for update`;
      const now = (await roomTypes(tx)).find((t) => t.id === id);
      // saving an old window would silently remove a room that another person added
      if (now && (now.name !== seen.name || now.rate !== seen.rate || showRooms(now.rooms.map((r) => r.number)) !== seen.rooms)) throw new UserError("Someone else changed this Room Type. Reload this page and try again");
    }
    const [same] = await tx`select 1 from room_types where lower(name) = lower(${name}) and id is distinct from ${id}`;
    if (same) throw new UserError("This Room Type is already used");
    const [taken] = await tx<{ number: number }[]>`
      select number from rooms where active and number = any(${numbers}) and room_type_id is distinct from ${id} order by number limit 1`;
    if (taken) throw new UserError(`Room ${taken.number} is already in another Room Type`);
    const [t] = id
      ? await tx<{ id: string }[]>`update room_types set name = ${name}, rate = ${i.rate} where id = ${id} returning id`
      : await tx<{ id: string }[]>`insert into room_types ${tx({ hotelId: ctx.hotel.id, name, rate: i.rate })} returning id`;
    if (!t) throw new UserError("This Room Type no longer exists");
    await removeRooms(tx, tx`room_type_id = ${t.id} and number <> all(${numbers})`);
    // a room that was removed before comes back with its history
    for (const number of numbers) {
      await tx`insert into rooms ${tx({ hotelId: ctx.hotel.id, roomTypeId: t.id, number })}
        on conflict (hotel_id, number) do update set room_type_id = excluded.room_type_id, active = true`;
    }
    await logHotel(tx, ctx, id ? "Edit Room Type" : "Add Room Type", `${name}, ${numbers.length} rooms`);
  });
  return name;
}

async function removeRooms(tx: Tx, which: ReturnType<Tx>) {
  const rooms = await tx<{ id: string; number: number }[]>`select id, number from rooms where active and ${which} for update`;
  const ids = rooms.map((r) => r.id);
  if (!ids.length) return;
  const [used] = await tx<{ number: number }[]>`
    select r.number from bookings b join rooms r on r.id = b.room_id
    where b.room_id = any(${ids}) and b.status in ('Assigned', 'Checked in') order by r.number limit 1`;
  if (used) throw new UserError(`Room ${used.number} has a guest or a booking`);
  await tx`update rooms set active = false where id = any(${ids})`;
}

export async function deleteRoomType(ctx: HotelContext, id: string) {
  return inHotel(ctx, async (tx) => {
    const [t] = await tx<{ name: string }[]>`select name from room_types where id = ${id} for update`;
    if (!t) throw new UserError("This Room Type no longer exists");
    const [open] = await tx`select 1 from bookings where room_type_id = ${id} and status in ('Unassigned', 'Assigned', 'Checked in')`;
    if (open) throw new UserError(`${t.name} has a guest or a booking`);
    await removeRooms(tx, tx`room_type_id = ${id}`);
    const [past] = await tx`select 1 from bookings where room_type_id = ${id} limit 1`;
    const [kept] = await tx`select 1 from bookings b join rooms r on r.id = b.room_id where r.room_type_id = ${id} limit 1`;
    if (past || kept) throw new UserError(`${t.name} has old bookings, so it must stay. You can edit it instead`);
    await tx`delete from maintenance where room_id in (select id from rooms where room_type_id = ${id})`;
    await tx`delete from rooms where room_type_id = ${id}`;
    await tx`delete from room_types where id = ${id}`;
    await logHotel(tx, ctx, "Delete Room Type", t.name);
    return t.name;
  });
}

export async function setOutOfOrder(ctx: HotelContext, i: { roomId: string; from: string; to: string; reason: string }) {
  if (daysBetween(i.from, i.to) < 1) throw new UserError("To Date must be after From Date");
  return inHotel(ctx, async (tx) => {
    const room = await takeRoom(tx, i.roomId, i.from, i.to);
    await tx`insert into maintenance ${tx({ hotelId: ctx.hotel.id, roomId: i.roomId, fromDate: i.from, toDate: i.to, reason: i.reason.trim(), createdBy: ctx.user.username })}`;
    await logHotel(tx, ctx, "Out Of Order", `${showDay(i.from)} to ${showDay(i.to)}${i.reason.trim() ? `, ${i.reason.trim()}` : ""}`, { roomNo: room.number });
    return room.number;
  });
}

/** The room works again today: past days stay in the reports, and the rest is removed. */
export async function endOutOfOrder(ctx: HotelContext, id: string, today: string) {
  return inHotel(ctx, async (tx) => {
    const [m] = await tx<{ fromDate: string; toDate: string; number: number }[]>`
      select m.from_date, m.to_date, r.number from maintenance m join rooms r on r.id = m.room_id where m.id = ${id} for update of m`;
    if (!m) throw new UserError("This was already removed");
    if (m.fromDate < today) await tx`update maintenance set to_date = least(to_date, ${today}::date) where id = ${id}`;
    else await tx`delete from maintenance where id = ${id}`;
    await logHotel(tx, ctx, "Out Of Order", "Back in service", { roomNo: m.number });
    return m.number;
  });
}
