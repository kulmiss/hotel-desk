"use client";
import { useRef } from "react";
import { Dialog } from "@/components/ui";
import { printElement } from "@/components/export";
import { showDay, showTime } from "@/lib/dates";
import { money, num } from "@/lib/money";
import type { BookingDetail } from "@/lib/types";
import { useHotel } from "./HotelProvider";

export type DocumentTitle = "Invoice" | "Booking Voucher" | "Receipt" | "Guest Registration Card" | "Room Voucher";
type Line = [label: string, value: string, bold?: boolean];

export function documentLines(title: DocumentTitle, d: BookingDetail, currency: string, timeZone: string): Line[] {
  const { booking: b, guest: g } = d, m = (n: number) => money(n, currency);
  if (title === "Invoice" || title === "Booking Voucher") {
    return [[`Room Charges, ${b.nights} ${b.nights === 1 ? "night" : "nights"} x ${num(b.rate)}`, m(b.roomAmount)], ...d.services.map((s): Line => [`${s.name} x ${s.qty}, ${showDay(s.serviceDate)}`, m(s.qty * s.amount)]),
      ...(b.discount ? [["Discount", m(-b.discount)] as Line] : []), ["Total Amount", m(b.total), true], ["Payments", m(b.paid)], ["Balance", m(b.balance), true]];
  }
  if (title === "Receipt") return [...d.payments.map((p): Line => [`Receipt ${p.receiptNo}, ${p.type}, ${showTime(p.paidAt, timeZone)}`, m(p.amount)]), ["Total", m(b.paid), true]];
  if (title === "Guest Registration Card") {
    const blank = "____________________";
    return [["Identity", g.idType || blank], ["ID detail", g.idNumber || blank], ["Date of Birth", showDay(g.dateOfBirth) || blank], ["Country", g.country || blank], ["Address", [g.address, g.city, g.state].filter(Boolean).join(", ") || blank],
      ...d.extraGuests.map((x, i): Line => [`Guest ${i + 2}`, [x.name, x.idNumber].filter(Boolean).join(", ")]), ["Guest signature", blank]];
  }
  return [];
}

export function BookingDocument({ title, detail, close }: { title: DocumentTitle; detail: BookingDetail; close: () => void }) {
  const { hotel, today } = useHotel(), b = detail.booking, paper = useRef<HTMLDivElement>(null);
  const info: [string, string | number][] = [["Booking ID", b.ref], ["Folio No.", b.folioNo], ["Name", b.guestName], ["Bill To", b.billTo], ["Phone", b.phone || "-"], ["Room Type", b.roomType], ["Checkin", showDay(b.checkIn)], ["Checkout", showDay(b.checkOut)], ["Room Number", b.roomNo ?? "-"], ["No. of guest", b.pax], ["Meal Plan", b.mealPlan], ["Date", showDay(today())]];
  return (
    <Dialog label={title} onClose={close} width={720}>
      <div ref={paper} className="stack">
        <div className="ph"><div><strong style={{ fontSize: 18 }}>{hotel.name}</strong><div>{[hotel.city, hotel.phone].filter(Boolean).join(", ")}</div></div><h2 className="h1" style={{ fontSize: 24 }}>{title}</h2></div>
        <div className="two" style={{ gap: "2px 20px" }}>{info.map(([k, v]) => <div key={k} className="kv"><span>{k}</span><strong style={{ fontWeight: 500, overflowWrap: "anywhere" }}>: {v}</strong></div>)}</div>
        <div>{documentLines(title, detail, hotel.currency, hotel.timeZone).map(([k, v, bold], i) => <div key={i} className="row between" style={{ flexWrap: "nowrap", breakInside: "avoid", padding: "8px 0", borderBottom: "1px solid #dfe3e5", fontWeight: bold ? 700 : 400 }}><span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{k}</span><span style={{ flexShrink: 0, maxWidth: "65%", overflowWrap: "anywhere" }}>{v}</span></div>)}</div>
      </div>
      <div className="row end"><button type="button" className="btn" onClick={close}>← Back</button><button type="button" className="btn" onClick={() => printElement(paper.current!, `${title} ${b.ref}`)}>Print</button></div>
    </Dialog>
  );
}
