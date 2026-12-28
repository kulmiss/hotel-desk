import { db, type Tx } from "./db";
import type { Permissions } from "@/lib/permissions";

export type Hotel = {
  id: string; slug: string; name: string; city: string; phone: string;
  currency: string; timeZone: string; status: "Active" | "Suspended";
};
/** Who is working, and in which hotel. Every hotel service takes one. */
export type HotelContext = {
  hotel: Hotel;
  user: { id: string; username: string; name: string; isSuperadmin: boolean };
  permissions: Permissions;
};

/**
 * Runs queries that can only see one hotel. The role and the hotel id last until the
 * transaction ends, and PostgreSQL's row level security does the rest.
 */
export function inHotel<T>(ctx: { hotel: { id: string } }, work: (tx: Tx) => Promise<T>): Promise<T> {
  return db().begin(async (tx) => {
    await tx`select set_config('app.hotel_id', ${ctx.hotel.id}, true)`;
    await tx`set local role hotel_tenant`;
    return work(tx);
  }) as Promise<T>;
}
