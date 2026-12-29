import type { Booking, Maintenance, RoomType } from "./types";

type Stay = Pick<Booking, "roomId" | "status" | "checkIn" | "checkOut" | "complimentary" | "pax">;

/** Who has the room on that day. A guest who should have left still has it until checked out, and on past days the guest who left is shown. */
export function stayOn<T extends Stay>(bookings: T[], roomId: string, day: string, today: string): T | undefined {
  const here = bookings.filter((b) => b.roomId === roomId && (
    (["Assigned", "Checked in", "Checked out"].includes(b.status) && b.checkIn <= day && b.checkOut > day) ||
    (b.status === "Checked in" && day <= today && b.checkIn <= day && b.checkOut <= day)));
  return here.find((b) => b.status === "Checked in") ?? here.find((b) => b.status === "Checked out") ?? here[0];
}
export const maintenanceOn = (list: Maintenance[], roomId: string, day: string) =>
  list.find((m) => m.roomId === roomId && m.fromDate <= day && m.toDate > day);

export type Counts = { guests: number; occupied: number; available: number; complimentary: number; maintenance: number; assigned: number };
export function countRooms(roomIds: string[], bookings: Stay[], maintenance: Maintenance[], day: string, today: string): Counts {
  const c: Counts = { guests: 0, occupied: 0, available: 0, complimentary: 0, maintenance: 0, assigned: 0 };
  for (const id of roomIds) {
    const b = stayOn(bookings, id, day, today);
    // a guest in the room counts, even if the room was also marked Out Of Order
    if (b?.status === "Checked in" || b?.status === "Checked out") {
      c.guests += b.pax;
      if (b.complimentary) c.complimentary++; else c.occupied++;
    } else if (maintenanceOn(maintenance, id, day)) c.maintenance++;
    else if (b) c.assigned++;
    else c.available++;
  }
  return c;
}
export const allRooms = (types: RoomType[]) => types.flatMap((t) => t.rooms.map((r) => ({ ...r, type: t.name })));
