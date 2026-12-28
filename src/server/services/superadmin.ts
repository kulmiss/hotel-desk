import { db, type Tx } from "../db";
import { logSuperadmin } from "../log";
import { hashPassword, passwordProblem } from "../password";
import type { Hotel } from "../tenant";
import { CURRENCIES } from "@/config/app";
import { dayIn } from "@/lib/dates";
import { UserError } from "@/lib/result";
import { cleanPermissions, MODULE_NAMES, type Permissions } from "@/lib/permissions";

export type HotelRow = Hotel & { createdAt: string; rooms: number; usernames: number; occupied: number };
export type RoleRow = { id: string; name: string; description: string; permissions: Permissions; usernames: number };
export type UserRow = {
  id: string; name: string; username: string; phone: string; status: "Active" | "Disabled";
  hotelId: string; hotel: string; roleId: string; role: string;
};
export type SuperadminLog = { id: number; at: string; action: string; details: string; changedBy: string };

export const slugify = (t: string) => t.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-/, "").slice(0, 60).replace(/-$/, "");

export const listHotels = () => db()<HotelRow[]>`
  select h.*, (select count(*)::int from rooms where hotel_id = h.id and active) as rooms,
    (select count(*)::int from users where hotel_id = h.id) as usernames,
    (select count(*)::int from bookings where hotel_id = h.id and status = 'Checked in') as occupied
  from hotels h order by h.created_at`;
export const listRoles = () => db()<RoleRow[]>`
  select r.id, r.name, r.description, r.permissions,
    (select count(*)::int from users where role_id = r.id) as usernames
  from roles r order by r.created_at, r.name`;
export const listUsers = () => db()<UserRow[]>`
  select u.id, u.name, u.username, u.phone, u.status, u.hotel_id, h.name as hotel, u.role_id, r.name as role
  from users u join hotels h on h.id = u.hotel_id join roles r on r.id = u.role_id order by h.created_at, u.created_at`;
export const listSuperadminLogs = (from: string, to: string, timeZone: string) => db()<SuperadminLog[]>`
  select id, at, action, details, changed_by from activity_logs
  where hotel_id is null and at >= (${from}::date::timestamp at time zone ${timeZone})
    and at < ((${to}::date + 1)::timestamp at time zone ${timeZone})
  order by at desc, id desc limit 5000`;
export async function findHotel(slug: string): Promise<Hotel | null> {
  const [h] = await db()<Hotel[]>`
    select id, slug, name, city, phone, currency, time_zone, status from hotels where slug = ${slug}`;
  return h ?? null;
}

const checkUsername = (raw: string) => {
  const username = raw.trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,40}$/.test(username)) throw new UserError("Username: at least 3 letters or numbers, no spaces");
  return username;
};
const checkPassword = (p: string) => {
  const problem = passwordProblem(p);
  if (problem) throw new UserError(problem);
};
const required = (v: string, label: string) => {
  if (!v.trim()) throw new UserError(`${label} is required`);
  return v.trim();
};

/** Turns "already exists" database errors into words. */
async function unique<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (e) {
    const c = (e as { constraint_name?: string }).constraint_name;
    if (c === "users_username_key") throw new UserError("This username is already used");
    if (c === "hotels_slug_key") throw new UserError("This Hotel ID is already used");
    if (c === "roles_name_key") throw new UserError("This Role is already used");
    if (c === "users_role_id_fkey") throw new UserError("Some usernames still have this role. Give them another role first");
    throw e;
  }
}
const run = <T>(work: (tx: Tx) => Promise<T>) => unique(db().begin(work) as Promise<T>);

export type HotelInput = { name: string; city: string; phone: string; currency: string; timeZone: string };
const checkHotel = (i: HotelInput) => {
  if (!CURRENCIES.includes(i.currency)) throw new UserError("Choose a Currency");
  try { dayIn(i.timeZone); } catch { throw new UserError("Choose a Time Zone"); }
  return { name: required(i.name, "Hotel Name"), city: i.city.trim(), phone: i.phone.trim(), currency: i.currency, timeZone: i.timeZone };
};

export async function addHotel(by: string, i: HotelInput & { slug: string; admin: string; username: string; password: string }) {
  const hotel = checkHotel(i), slug = slugify(required(i.slug, "Hotel ID"));
  if (!slug) throw new UserError("Hotel ID: use letters and numbers");
  const name = required(i.admin, "Hotel Admin Name"), username = checkUsername(i.username);
  checkPassword(i.password);
  const passwordHash = await hashPassword(i.password);
  await run(async (tx) => {
    const [role] = await tx<{ id: string }[]>`select id from roles where lower(name) = 'hotel admin'`;
    if (!role) throw new UserError('Add a role with the name "Hotel Admin" first');
    const [h] = await tx<{ id: string }[]>`insert into hotels ${tx({ ...hotel, slug })} returning id`;
    await tx`insert into users ${tx({ hotelId: h.id, roleId: role.id, name, username, phone: hotel.phone, passwordHash })}`;
    await logSuperadmin(tx, by, "Add Hotel", `${hotel.name}, ${username}`);
  });
  return { name: hotel.name, username };
}

export async function editHotel(by: string, id: string, i: HotelInput) {
  const hotel = checkHotel(i);
  await run(async (tx) => {
    const [old] = await tx<Hotel[]>`select * from hotels where id = ${id} for update`;
    if (!old) throw new UserError("This hotel no longer exists");
    await tx`update hotels set ${tx(hotel)} where id = ${id}`;
    await logSuperadmin(tx, by, "Edit Hotel", hotel.name + (old.currency === hotel.currency ? "" : `, ${old.currency} to ${hotel.currency}`));
  });
}

export async function setHotelStatus(by: string, id: string, status: Hotel["status"]) {
  return run(async (tx) => {
    const [h] = await tx<{ name: string }[]>`update hotels set status = ${status} where id = ${id} returning name`;
    if (!h) throw new UserError("This hotel no longer exists");
    if (status === "Suspended") await tx`delete from sessions where user_id in (select id from users where hotel_id = ${id})`;
    await logSuperadmin(tx, by, status === "Suspended" ? "Suspend" : "Activate", h.name);
    return h.name;
  });
}

export async function saveRole(by: string, id: string | null, i: { name: string; description: string; permissions: Record<string, string[]> }) {
  const name = required(i.name, "Role"), permissions = cleanPermissions(i.permissions);
  if (!Object.keys(permissions).length) throw new UserError("Switch on View for at least one screen");
  await run(async (tx) => {
    const row = { name, description: i.description.trim(), permissions: tx.json(permissions) };
    if (!id) {
      await tx`insert into roles ${tx(row)}`;
      return logSuperadmin(tx, by, "Add Role", name);
    }
    const [old] = await tx<{ name: string; permissions: Permissions }[]>`select name, permissions from roles where id = ${id} for update`;
    if (!old) throw new UserError("This role no longer exists");
    // new hotels get this role for their first username, so it keeps its name
    if (old.name.toLowerCase() === "hotel admin" && name.toLowerCase() !== "hotel admin") throw new UserError("The Hotel Admin role must keep its name");
    await tx`update roles set ${tx(row)} where id = ${id}`;
    const changed = MODULE_NAMES.filter((m) => String(old.permissions[m] ?? "") !== String(permissions[m] ?? ""));
    await logSuperadmin(tx, by, "Edit Role", name + (changed.length ? `: ${changed.join(", ")}` : ""));
  });
  return name;
}

export async function deleteRole(by: string, id: string) {
  return run(async (tx) => {
    const [r] = await tx<{ name: string }[]>`select name from roles where id = ${id}`;
    if (!r) throw new UserError("This role no longer exists");
    if (r.name.toLowerCase() === "hotel admin") throw new UserError("The Hotel Admin role cannot be deleted, because new hotels need it");
    await tx`delete from roles where id = ${id}`;
    await logSuperadmin(tx, by, "Delete Role", r.name);
    return r.name;
  });
}

export type UserInput = { name: string; phone: string; hotelId: string; roleId: string; username: string; status: "Active" | "Disabled" };
export async function saveUser(by: string, id: string | null, i: UserInput & { password?: string }) {
  const row = { name: required(i.name, "Name"), phone: i.phone.trim(), hotelId: i.hotelId, roleId: i.roleId, username: checkUsername(i.username), status: i.status };
  let passwordHash = "";
  if (!id) {
    checkPassword(i.password ?? "");
    passwordHash = await hashPassword(i.password!);
  }
  await run(async (tx) => {
    const [names] = await tx<{ hotel: string; role: string }[]>`
      select h.name as hotel, r.name as role from hotels h, roles r where h.id = ${i.hotelId} and r.id = ${i.roleId}`;
    if (!names) throw new UserError("Choose a Hotel and a Role");
    if (id) {
      const [old] = await tx<{ hotelId: string }[]>`select hotel_id from users where id = ${id} and not is_superadmin for update`;
      if (!old) throw new UserError("This username no longer exists");
      await tx`update users set ${tx(row)} where id = ${id}`;
      if (row.status === "Disabled" || old.hotelId !== row.hotelId) await tx`delete from sessions where user_id = ${id}`;
    } else await tx`insert into users ${tx({ ...row, passwordHash })}`;
    await logSuperadmin(tx, by, id ? "Edit Username" : "Add Username", `${row.username}, ${names.role}, ${names.hotel}`);
  });
  return row.username;
}

export async function setUserStatus(by: string, id: string, status: "Active" | "Disabled") {
  return run(async (tx) => {
    const [u] = await tx<{ username: string }[]>`update users set status = ${status} where id = ${id} and not is_superadmin returning username`;
    if (!u) throw new UserError("This username no longer exists");
    if (status === "Disabled") await tx`delete from sessions where user_id = ${id}`;
    await logSuperadmin(tx, by, status === "Active" ? "Activate" : "Disable", u.username);
    return u.username;
  });
}

export async function resetPassword(by: string, id: string, password: string) {
  checkPassword(password);
  const passwordHash = await hashPassword(password);
  return run(async (tx) => {
    const [u] = await tx<{ username: string }[]>`update users set password_hash = ${passwordHash} where id = ${id} and not is_superadmin returning username`;
    if (!u) throw new UserError("This username no longer exists");
    await tx`delete from sessions where user_id = ${id}`;
    await tx`delete from login_failures where username = ${u.username}`;
    await logSuperadmin(tx, by, "Reset Password", u.username);
    return u.username;
  });
}
