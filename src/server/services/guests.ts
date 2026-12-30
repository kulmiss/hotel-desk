import type { Tx } from "../db";
import { inHotel, type HotelContext } from "../tenant";
import { logHotel } from "../log";
import { phoneDigits, phoneQuery } from "@/lib/phone";
import { UserError } from "@/lib/result";
import type { Booking, Guest, GuestRow } from "@/lib/types";

export const GUEST_LIMIT = 5000;
export const guestColumns = ["id", "name", "phone", "email", "dateOfBirth", "gender", "vip", "country", "state", "city", "zip", "address", "idType", "idNumber"] as const;
export type GuestInput = Omit<Guest, "id">;
const like = (q: string) => `%${q.trim().replace(/[\\%_]/g, "\\$&")}%`;

const phoneLike = (tx: Tx, q: string) => (phoneQuery(q) ? tx`or regexp_replace(phone, '\\D', '', 'g') like ${`%${phoneQuery(q)}%`}` : tx``);

export const listGuests = (ctx: HotelContext, q = "") => inHotel(ctx, (tx) => tx<GuestRow[]>`
  select ${tx(guestColumns.map((c) => `g.${c}`))}, exists (select 1 from guest_photos p where p.guest_id = g.id) as has_photo,
    coalesce(s.value, 0) as total_value, coalesce(s.stays, 0) as stays
  from guests g left join (
    select guest_id, count(*)::int as stays, sum(total) filter (where status not in ('Cancelled', 'No Show')) as value
    from booking_rows group by guest_id) s on s.guest_id = g.id
  ${q.trim() ? tx`where g.name ilike ${like(q)} or g.phone ilike ${like(q)} or g.email ilike ${like(q)} or g.id_number ilike ${like(q)} ${phoneLike(tx, q)}` : tx``}
  order by g.created_at desc, g.name, g.id limit ${GUEST_LIMIT}`);

/** Suggestions while a name is typed in the booking window. */
export const findGuests = (ctx: HotelContext, q: string) => inHotel(ctx, (tx) => tx<Guest[]>`
  select ${tx([...guestColumns])} from guests where name ilike ${like(q)} or phone ilike ${like(q)} ${phoneLike(tx, q)} order by created_at desc, name, id limit 8`);

export const guestStays = (ctx: HotelContext, guestId: string) => inHotel(ctx, (tx) =>
  tx<Booking[]>`select * from booking_rows where guest_id = ${guestId} order by check_in desc, ref desc`);

/** A returning guest has the same name and phone. Two different ID numbers are two people, as in findDuplicates. */
export async function findOrAddGuest(tx: Tx, ctx: HotelContext, g: GuestInput): Promise<string> {
  const same = await tx<Guest[]>`select ${tx([...guestColumns])} from guests where lower(name) = lower(${g.name}) order by created_at, id`;
  const known = (x: Guest) => x.idNumber.trim().toLowerCase(), id = g.idNumber.trim().toLowerCase();
  const near = same.filter((x) => phoneDigits(x.phone) === phoneDigits(g.phone));
  const old = near.find((x) => known(x) === id) ?? (phoneDigits(g.phone) ? near.find((x) => !known(x) || !id) : undefined);
  if (old) {
    // what was typed now wins, but an empty field never erases what we know
    const news = Object.fromEntries(Object.entries(g).filter(([, v]) => v));
    await tx`update guests set ${tx(news)} where id = ${old.id}`;
    return old.id;
  }
  const [row] = await tx<{ id: string }[]>`insert into guests ${tx({ ...g, hotelId: ctx.hotel.id })} returning id`;
  return row.id;
}

/** Only the fields in "g" change, so two people can correct the same guest. */
export async function saveGuest(ctx: HotelContext, id: string, g: Partial<GuestInput>) {
  if (g.name !== undefined && !g.name.trim()) throw new UserError("Name is required");
  if (!Object.keys(g).length) return;
  await inHotel(ctx, async (tx) => {
    // Bill To starts as the guest's name, so it follows a corrected name
    if (g.name) await tx`update bookings b set bill_to = ${g.name.trim()} from guests g where g.id = ${id} and b.guest_id = g.id and b.bill_to = g.name`;
    const [row] = await tx<{ name: string }[]>`update guests set ${tx({ ...g, ...(g.name ? { name: g.name.trim() } : {}) })} where id = ${id} returning name`;
    if (!row) throw new UserError("This guest no longer exists");
    await logHotel(tx, ctx, "Edit Guest", "", { guestName: row.name });
  });
}

type Slim = { id: string; name: string; phone: string; idNumber: string };
/**
 * Finds guests entered twice: same name, and the same phone. A copy without a phone counts only when
 * a single phone is known for that name. Two different ID numbers always mean two different people.
 */
export function findDuplicates(guests: Slim[]) {
  const byName = new Map<string, Slim[]>();
  for (const g of guests) {
    const k = g.name.trim().toLowerCase().replace(/\s+/g, " ");
    byName.set(k, [...(byName.get(k) ?? []), g]);
  }
  const merges: { keep: string; drop: string[] }[] = [];
  for (const group of byName.values()) {
    if (group.length < 2) continue;
    const phones = [...new Set(group.map((g) => phoneDigits(g.phone)).filter(Boolean))];
    for (const phone of phones.length ? phones : [""]) {
      const same = group.filter((g) => phoneDigits(g.phone) === phone || (!phoneDigits(g.phone) && phones.length <= 1));
      if (new Set(same.map((g) => g.idNumber.trim().toLowerCase()).filter(Boolean)).size > 1) continue;
      if (same.length < 2) continue;
      const keep = same.find((g) => g.phone && g.idNumber) ?? same.find((g) => g.phone) ?? same[0];
      merges.push({ keep: keep.id, drop: same.filter((g) => g !== keep).map((g) => g.id) });
    }
  }
  return merges;
}

export async function removeDuplicates(ctx: HotelContext) {
  return inHotel(ctx, async (tx) => {
    const merges = findDuplicates(await tx<Slim[]>`select id, name, phone, id_number from guests order by created_at, id for update`);
    for (const { keep, drop } of merges) {
      await tx`update bookings set guest_id = ${keep} where guest_id = any(${drop})`;
      for (const c of guestColumns.filter((c) => !["id", "name", "vip"].includes(c))) {
        // fill what the kept guest is missing from the copies
        const empty = c === "dateOfBirth" ? tx`is null` : tx`= ''`;
        await tx`update guests g set ${tx(c)} = d.${tx(c)} from guests d
          where g.id = ${keep} and g.${tx(c)} ${empty} and d.id = (select x.id from guests x where x.id = any(${drop}) and not (x.${tx(c)} ${empty}) limit 1)`;
      }
      await tx`update guests set vip = true where id = ${keep} and exists (select 1 from guests where id = any(${drop}) and vip)`;
      await tx`update guest_photos set guest_id = ${keep} where guest_id = (select guest_id from guest_photos where guest_id = any(${drop}) limit 1)
        and not exists (select 1 from guest_photos where guest_id = ${keep})`;
      await tx`delete from guests where id = any(${drop})`;
    }
    const n = merges.reduce((a, m) => a + m.drop.length, 0);
    if (n) await logHotel(tx, ctx, "Remove Duplicates", `${n} guests merged`);
    return n;
  });
}

export async function savePhoto(ctx: HotelContext, guestId: string, data: Buffer) {
  const mime = data.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) ? "image/jpeg"
    : data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) ? "image/png"
    : data.subarray(0, 4).toString() === "RIFF" && data.subarray(8, 12).toString() === "WEBP" ? "image/webp" : "";
  if (!mime) throw new UserError("Choose a JPG, PNG or WebP picture");
  await inHotel(ctx, async (tx) => {
    const [g] = await tx<{ name: string }[]>`select name from guests where id = ${guestId}`;
    if (!g) throw new UserError("This guest no longer exists");
    await tx`insert into guest_photos ${tx({ guestId, hotelId: ctx.hotel.id, mime, data })}
      on conflict (guest_id) do update set mime = excluded.mime, data = excluded.data, uploaded_at = now()`;
    await logHotel(tx, ctx, "Photo Id", "Photo Id uploaded", { guestName: g.name });
  });
}
export const readPhoto = (ctx: HotelContext, guestId: string) => inHotel(ctx, async (tx) => {
  const [p] = await tx<{ mime: string; data: Buffer }[]>`select mime, data from guest_photos where guest_id = ${guestId}`;
  return p ?? null;
});

export async function importGuests(ctx: HotelContext, rows: GuestInput[]) {
  return inHotel(ctx, async (tx) => {
    for (const g of rows) await findOrAddGuest(tx, ctx, g);
    await logHotel(tx, ctx, "Upload Guests", `${rows.length} guests`);
    return rows.length;
  });
}
