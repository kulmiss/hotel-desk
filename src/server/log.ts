import type { Tx } from "./db";
import type { HotelContext } from "./tenant";

type BookingInfo = { id: string; ref: string; guestName: string; folioNo: string; roomNo: number | null };

export async function logHotel(
  tx: Tx, ctx: HotelContext, action: string, details = "",
  about: { booking?: BookingInfo; roomNo?: number | null; guestName?: string } = {},
) {
  const b = about.booking;
  await tx`insert into activity_logs ${tx({
    hotelId: ctx.hotel.id, action, details, changedBy: ctx.user.username,
    bookingId: b?.id ?? null, bookingRef: b?.ref ?? "", guestName: about.guestName ?? b?.guestName ?? "",
    folioNo: b?.folioNo ?? "", roomNo: about.roomNo ?? b?.roomNo ?? null,
  })}`;
}

export async function logSuperadmin(tx: Tx, by: string, action: string, details = "") {
  await tx`insert into activity_logs ${tx({ action, details, changedBy: by })}`;
}
