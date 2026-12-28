"use client";
import type { Column } from "@/components/DataTable";
import { link } from "@/components/DataTable";
import { showDay, showTime } from "@/lib/dates";
import { lookOf, type Booking, type LogRow } from "@/lib/types";
import type { useHotel } from "./HotelProvider";

type H = ReturnType<typeof useHotel>;

/** Booking columns that several tables share. */
export const bookingColumns = (h: H) => {
  const c = h.hotel.currency, open = link<Booking>((b) => h.openBooking(b.id));
  return {
    ref: { label: "Booking ID", value: (b) => b.ref, cell: open }, guest: { label: "Guest Name", value: (b) => b.guestName, cell: open },
    room: { label: "Room No.", value: (b) => b.roomNo, show: (b) => String(b.roomNo ?? "") }, type: { label: "Room Type", value: (b) => b.roomType, pick: true },
    checkIn: { label: "Checkin", value: (b) => b.checkIn, show: (b) => showDay(b.checkIn) }, checkOut: { label: "Checkout", value: (b) => b.checkOut, show: (b) => showDay(b.checkOut) },
    bookedAt: { label: "Booking Date", value: (b) => b.bookedAt, show: (b) => showTime(b.bookedAt, h.hotel.timeZone) }, nights: { label: "Nights", value: (b) => b.nights, numeric: true },
    status: { label: "Status", value: (b) => lookOf(b, h.today()), pick: true }, total: { label: `Total (${c})`, value: (b) => b.total, sum: true },
    paid: { label: `Payments (${c})`, value: (b) => b.paid, sum: true }, balance: { label: `Balance (${c})`, value: (b) => b.balance, sum: true },
  } satisfies Record<string, Column<Booking>>;
};

export const logColumns = (h: H): Column<LogRow>[] => [
  { label: "Date", value: (l) => l.at, show: (l) => showTime(l.at, h.hotel.timeZone) }, { label: "Action Type", value: (l) => l.action, pick: true },
  { label: "Booking Id", value: (l) => l.bookingRef, cell: link((l) => l.bookingId && h.openBooking(l.bookingId)) }, { label: "Guest Name", value: (l) => l.guestName },
  { label: "Folio No", value: (l) => l.folioNo }, { label: "Room No", value: (l) => l.roomNo, show: (l) => String(l.roomNo ?? "") }, { label: "Details", value: (l) => l.details }, { label: "Changed By", value: (l) => l.changedBy, pick: true },
];
