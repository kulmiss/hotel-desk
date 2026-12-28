import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { findSession, type SessionUser } from "./services/auth";
import { findHotel } from "./services/superadmin";
import type { HotelContext } from "./tenant";
import { ALL_PERMISSIONS, allows, screensFor, type Action, type Module } from "@/lib/permissions";

export const COOKIE = "session";

export const currentUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  return token ? findSession(token) : null;
});

/** Where a person starts after signing in. */
export function homeOf(u: SessionUser) {
  if (u.isSuperadmin) return "/admin/hotels";
  const first = screensFor(u.permissions)[0];
  return first ? `/h/${u.hotelSlug}/${first.path}` : "/no-access";
}

export async function requireSuperadmin() {
  const u = await currentUser();
  if (!u) redirect("/login");
  if (!u.isSuperadmin) redirect(homeOf(u));
  return u;
}

/** The hotel in the address, if this person may work in it. */
export const hotelContext = cache(async (slug: string): Promise<(HotelContext & { role: string }) | null> => {
  const u = await currentUser();
  if (!u || (!u.isSuperadmin && u.hotelSlug !== slug)) return null;
  const hotel = await findHotel(slug);
  if (!hotel) return null;
  return { hotel, user: u, role: u.role, permissions: u.isSuperadmin ? ALL_PERMISSIONS : u.permissions };
});

/** For pages. Another hotel looks the same as one that does not exist. */
export async function requireHotel(slug: string, module?: Module) {
  const ctx = await hotelContext(slug);
  if (!ctx) {
    if (!(await currentUser())) redirect("/login");
    notFound();
  }
  if (module && !allows(ctx.permissions, module)) redirect(homeOf((await currentUser())!));
  return { ...ctx, can: (m: Module, a: Action = "view") => allows(ctx.permissions, m, a) };
}
