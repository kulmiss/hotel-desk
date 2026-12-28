"use server";
import { z } from "zod";
import { superadminAction } from "@/server/action";
import { id, text } from "@/server/schemas";
import * as s from "@/server/services/superadmin";

const short = z.string().max(120, "This text is too long"), password = z.string().max(200, "Password is too long");
const hotel = z.object({ name: short, city: short, phone: z.string().max(40), currency: short, timeZone: short });
const user = z.object({ name: short, phone: z.string().max(40), hotelId: id, roleId: id, username: short, status: z.enum(["Active", "Disabled"]) });

export const addHotelAction = superadminAction(hotel.extend({ slug: short, admin: short, username: short, password }), async (u, i) => {
  const h = await s.addHotel(u.username, i);
  return { message: `${h.name} is added. ${h.username} can sign in now`, data: undefined };
});
export const editHotelAction = superadminAction(hotel.extend({ id }), async (u, { id, ...i }) => {
  await s.editHotel(u.username, id, i);
  return { message: "Hotel saved", data: undefined };
});
export const setHotelStatusAction = superadminAction(z.object({ id, status: z.enum(["Active", "Suspended"]) }), async (u, i) => {
  const name = await s.setHotelStatus(u.username, i.id, i.status);
  return { message: `${name} is ${i.status.toLowerCase()}`, data: undefined };
});
export const saveRoleAction = superadminAction(
  z.object({ id: id.nullable(), name: short, description: text, permissions: z.record(z.string(), z.array(z.string())) }), async (u, { id, ...i }) => {
    return { message: `${await s.saveRole(u.username, id, i)}: saved for every hotel`, data: undefined };
  });
export const deleteRoleAction = superadminAction(z.object({ id }), async (u, i) => ({ message: `${await s.deleteRole(u.username, i.id)} deleted`, data: undefined }));
export const saveUserAction = superadminAction(user.extend({ id: id.nullable(), password: password.optional() }), async (u, { id, ...i }) => {
  const name = await s.saveUser(u.username, id, i);
  return { message: id ? "Username saved" : `${name} can sign in now`, data: undefined };
});
export const setUserStatusAction = superadminAction(z.object({ id, status: z.enum(["Active", "Disabled"]) }), async (u, i) =>
  ({ message: `${await s.setUserStatus(u.username, i.id, i.status)}: ${i.status}`, data: undefined }));
export const resetPasswordAction = superadminAction(z.object({ id, password }), async (u, i) =>
  ({ message: `Password changed for ${await s.resetPassword(u.username, i.id, i.password)}`, data: undefined }));
