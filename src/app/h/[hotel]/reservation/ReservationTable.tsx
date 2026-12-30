"use client";
import { uploadBookingsAction } from "@/actions/hotel";
import { DataTable } from "@/components/DataTable";
import { saveText } from "@/components/export";
import { bookingColumns } from "@/components/hotel/columns";
import { useBookingActions } from "@/components/hotel/BookingPopup";
import { useHotel } from "@/components/hotel/HotelProvider";
import { UploadCsv } from "@/components/hotel/UploadCsv";
import { PageHead } from "@/components/PageHead";
import { toCsv } from "@/lib/csv";
import type { Booking } from "@/lib/types";

export function ReservationHead() {
  const h = useHotel();
  return (
    <PageHead title="Reservation Data">{h.can("Reservation", "add") && <>
      <button type="button" className="btn" onClick={() => h.many("Multi Booking")}>Multi Booking</button><button type="button" className="btn" onClick={() => h.many("Groups")}>Groups</button><button type="button" className="btn" onClick={h.outOfOrder}>Out Of Order</button>
      <button type="button" className="btn" onClick={() => h.newBooking({ complimentary: true })}>Complimentary</button><button type="button" className="btn" onClick={() => h.newBooking()}>Create Reservation</button></>}
    </PageHead>
  );
}
/** Download gives the same columns that Upload reads. */
export function ReservationFiles({ rows }: { rows: Booking[] }) {
  const h = useHotel();
  const download = () => saveText(toCsv([["Booking ID", "Customer Name", "Phone", "Email", "CheckIn", "CheckOut", "Category", "Room No.", "Rate", "Guests", "Amount", "Payments", "Status"],
    ...rows.map((b) => [b.ref, b.guestName, b.phone, b.email, b.checkIn, b.checkOut, b.roomType, b.roomNo, b.rate, b.pax, b.total, b.paid, b.status])]), `reservations ${h.today()}.csv`);
  return (
    <div className="join"><button type="button" className="btn" onClick={download}>Download</button>
      {h.can("Reservation", "add") && <UploadCsv send={(csv, once) => uploadBookingsAction(h.hotel.slug, { csv, once })} columns="Customer Name, CheckIn, CheckOut and Category (the Room Type). It can also have Phone, Email, Room No., Rate and Guests. Dates look like 2026-12-28" />}</div>
  );
}
export function ReservationTable({ rows }: { rows: Booking[] }) {
  const h = useHotel(), a = useBookingActions(), c = bookingColumns(h);
  return (
    <DataTable title="Reservation Data" size={20} rows={rows} rowKey={(b) => b.id} columns={[
      c.ref, { ...c.guest, label: "Customer Name" }, { ...c.bookedAt, label: "Booked On" }, { ...c.checkIn, label: "CheckIn" }, { ...c.checkOut, label: "CheckOut" }, { label: "Source", value: () => "PMS", pick: true },
      { label: "Guests", value: (b) => b.pax, numeric: true }, c.room, c.nights, { ...c.total, label: `Amount (${h.hotel.currency})` }, c.balance, { label: "Payment Mode", value: (b) => b.paymentMode, pick: true },
      { ...c.type, label: "Category" }, { label: "MealPlan", value: (b) => b.mealPlan, pick: true }, c.status,
    ]} actions={(b) => {
      const coming = ["Assigned", "Unassigned"].includes(b.status) && h.can("Reservation", "del");
      return [
        { label: "Edit", icon: "edit", disabled: !h.can("Reservation", "edit") || ["Cancelled", "No Show"].includes(b.status), onClick: () => h.editBooking(b.id) },
        { label: "No Show", icon: "noshow", disabled: !coming || b.checkIn > h.today(), onClick: () => a.cancel(b, "No Show") }, { label: "Cancel booking", icon: "trash", disabled: !coming, onClick: () => a.cancel(b, "Cancelled") },
      ];
    }} />
  );
}
