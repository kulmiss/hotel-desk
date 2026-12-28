"use client";
import { DataTable, type Column } from "@/components/DataTable";
import { bookingColumns } from "@/components/hotel/columns";
import { useHotel } from "@/components/hotel/HotelProvider";
import { showDay, showTime } from "@/lib/dates";
import type { Booking } from "@/lib/types";
import type { ReportData, ReportKind } from "@/server/services/reports";

export function ReportTable({ kind, data }: { kind: ReportKind; data: ReportData }) {
  const h = useHotel(), c = h.hotel.currency, b = bookingColumns(h), table = { title: kind, size: 20 };
  if (data.shape === "income") {
    return <DataTable {...table} rows={data.rows} rowKey={(p) => p.id} columns={[
      { label: "Date", value: (p) => p.paidAt, show: (p) => showTime(p.paidAt, h.hotel.timeZone) }, { label: "Receipt No.", value: (p) => p.receiptNo, show: (p) => String(p.receiptNo) }, { label: "Guest Name", value: (p) => p.payer },
      { label: "Room No.", value: (p) => p.roomNo, show: (p) => String(p.roomNo ?? "") }, { label: "Type of Payment", value: (p) => p.type, pick: true }, { label: "Details", value: (p) => p.details }, { label: `Amount (${c})`, value: (p) => p.amount, sum: true }]} />;
  }
  if (data.shape === "maintenance") {
    return <DataTable {...table} rows={data.rows} rowKey={(m) => m.id} columns={[{ label: "Room No.", value: (m) => m.roomNo, show: (m) => String(m.roomNo) }, { label: "Room Type", value: (m) => m.roomType, pick: true },
      { label: "From Date", value: (m) => m.fromDate, show: (m) => showDay(m.fromDate) }, { label: "To Date", value: (m) => m.toDate, show: (m) => showDay(m.toDate) }, { label: "Comments", value: (m) => m.reason }]} />;
  }
  if (data.shape === "rooms") {
    return <DataTable {...table} rows={data.rows} rowKey={(r) => r.id} columns={[{ label: "Room No.", value: (r) => r.roomNo, show: (r) => String(r.roomNo) }, { label: "Room Type", value: (r) => r.roomType, pick: true }, { label: "Status", value: (r) => r.status, pick: true }, { label: "Guest Name", value: (r) => r.guestName }]} />;
  }
  const mobile: Column<Booking> = { label: "Mobile", value: (r) => r.phone }, idNumber: Column<Booking> = { label: "Id Details", value: (r) => r.idNumber || "-" };
  const police: Column<Booking>[] = [b.guest, mobile, { label: "Identity", value: (r) => r.idType || "-" }, idNumber, { label: "Country", value: (r) => r.country || "-" }, b.room, b.checkIn, b.checkOut];
  const full: Column<Booking>[] = [
    b.guest, { label: "Source", value: () => "PMS" }, { label: "Segment", value: (r) => r.segment, pick: true }, { ...b.ref, label: "Booking Id" }, b.room, b.type, b.bookedAt, b.checkIn, b.checkOut, b.nights, { label: "PAX", value: (r) => r.pax, sum: true }, b.status,
    { label: "Rateplan", value: (r) => r.mealPlan }, { label: `Amount (${c})`, value: (r) => r.roomAmount, sum: true }, { label: `Avg. Rate (${c})`, value: (r) => r.rate, numeric: true }, b.total, b.paid, b.balance,
    { label: "Folio No.", value: (r) => r.folioNo }, mobile, { label: "E-Mail", value: (r) => r.email }, idNumber, { label: "Special Comments", value: (r) => r.specialRequest },
  ];
  return <DataTable {...table} rows={data.rows} rowKey={(r) => r.id} columns={kind === "Police Enquiry Report" ? police : full} />;
}
