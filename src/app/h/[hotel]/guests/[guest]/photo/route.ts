import type { NextRequest } from "next/server";
import { z } from "zod";
import { hotelContext } from "@/server/session";
import { readPhoto } from "@/server/services/guests";
import { allows } from "@/lib/permissions";

export async function GET(_: NextRequest, { params }: RouteContext<"/h/[hotel]/guests/[guest]/photo">) {
  const { hotel, guest } = await params, ctx = await hotelContext(hotel);
  const allowed = ctx && (allows(ctx.permissions, "Guests") || allows(ctx.permissions, "Reservation", "edit"));
  const photo = allowed && z.uuid().safeParse(guest).success ? await readPhoto(ctx, guest) : null;
  if (!photo) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(photo.data), { headers: { "Content-Type": photo.mime, "Cache-Control": "private, no-store", "Content-Security-Policy": "default-src 'none'" } });
}
