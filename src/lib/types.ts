import { daysBetween } from "./dates";

export type BookingStatus = "Unassigned" | "Assigned" | "Checked in" | "Checked out" | "Cancelled" | "No Show";

/** One row of the booking_rows view. */
export type Booking = {
  id: string; ref: string; folioNo: string; guestId: string; roomTypeId: string; roomId: string | null;
  checkIn: string; checkOut: string; status: BookingStatus; rate: number; discount: number;
  chargedNights: number | null; pax: number; segment: string; paymentMode: string; mealPlan: string;
  billTo: string; specialRequest: string; complimentary: boolean; bookedAt: string; bookedBy: string;
  checkedInAt: string | null; checkedOutAt: string | null;
  guestName: string; phone: string; email: string; idType: string; idNumber: string; country: string;
  roomType: string; roomNo: number | null; nights: number; roomAmount: number; services: number;
  total: number; paid: number; balance: number;
};
export type Guest = {
  id: string; name: string; phone: string; email: string; dateOfBirth: string | null; gender: string; vip: boolean;
  country: string; state: string; city: string; zip: string; address: string; idType: string; idNumber: string;
};
export type GuestRow = Guest & { totalValue: number; stays: number; hasPhoto: boolean };
export type RoomType = { id: string; name: string; rate: number; rooms: { id: string; number: number }[] };
export type Maintenance = { id: string; roomId: string; roomNo: number; roomType: string; fromDate: string; toDate: string; reason: string };
export type Service = { id: string; serviceDate: string; name: string; qty: number; amount: number };
export type Payment = {
  id: string; bookingId: string | null; payer: string; roomNo: number | null; receiptNo: number; paidAt: string;
  type: string; amount: number; details: string; comments: string; createdBy: string;
};
export type LogRow = {
  id: number; at: string; action: string; details: string; changedBy: string;
  bookingId: string | null; bookingRef: string; guestName: string; folioNo: string; roomNo: number | null;
};
export type BookingDetail = {
  booking: Booking; guest: Guest & { hasPhoto: boolean }; services: Service[]; payments: Payment[]; extraGuests: { id: string; name: string; idNumber: string }[];
};

/** Nights after the Check-Out Date that a guest is still in the room. They are already in "nights" and on the bill. */
export const lateNights = (b: Pick<Booking, "status" | "checkOut">, today: string) => (b.status === "Checked in" ? Math.max(0, daysBetween(b.checkOut, today)) : 0);

/** A booking as the calendar shows it. */
export type Look = BookingStatus | "Checking out" | "Complimentary" | "Maintenance" | "Available";
export function lookOf(b: Pick<Booking, "status" | "complimentary" | "checkOut">, today: string): Look {
  if (b.status !== "Checked in") return b.status;
  if (b.complimentary) return "Complimentary";
  return b.checkOut <= today ? "Checking out" : "Checked in";
}
export const COLOURS: Record<Look, [background: string, text: string]> = {
  Assigned: ["#f29ba6", "#222222"], "Checked in": ["#58de68", "#222222"], "Checking out": ["#b80f1c", "#ffffff"],
  "Checked out": ["#1d4a24", "#ffffff"], Maintenance: ["#666666", "#ffffff"], Complimentary: ["#d9ea4c", "#222222"],
  Unassigned: ["#dfe3e5", "#222222"], Cancelled: ["#dfe3e5", "#222222"], "No Show": ["#dfe3e5", "#222222"], Available: ["#ffffff", "#222222"],
};
