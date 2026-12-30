"use client";
import { useState } from "react";
import { checkInAction, checkOutAction, closeBookingAction, addServiceAction, exchangeOptionsAction, exchangeRoomAction, getBookingAction } from "@/actions/hotel";
import { Icon } from "@/components/Icon";
import { attempt, Dialog, useUI } from "@/components/ui";
import { SERVICES } from "@/config/app";
import { showDay, showTime } from "@/lib/dates";
import { money, num } from "@/lib/money";
import { lateNights, lookOf, type Booking } from "@/lib/types";
import { paymentFields, useHotel } from "./HotelProvider";
import { useLoad } from "./useLoad";

/** What can be done with a booking. The popup and the Reservation table share it. */
export function useBookingActions() {
  const h = useHotel(), { say, form } = useUI(), [busy, setBusy] = useState(false), slug = h.hotel.slug;
  const act = async (work: () => ReturnType<typeof checkInAction>) => {
    if (busy) return;
    setBusy(true);
    const r = await attempt(work);
    setBusy(false);
    say(r.ok ? r.message ?? "Saved" : r.error);
    // also after a refusal, which often means that another person changed the booking
    h.changed();
  };
  return {
    busy,
    checkIn: (b: Booking) => {
      if (b.status === "Unassigned") { say("Choose a Room No first"); return h.editBooking(b.id); }
      act(() => checkInAction(slug, { id: b.id }));
    },
    checkOut: (b: Booking) => {
      if (b.balance <= 0) return act(() => checkOutAction(slug, { id: b.id }));
      if (!h.can("Payments", "add")) return say(`Pay the balance of ${money(b.balance, h.hotel.currency)} first`);
      form({
        title: "Add Payment", note: `${b.guestName}, Room ${b.roomNo}. After Submit the guest is checked out.`, fields: paymentFields, done: h.changed,
        values: { type: "Cash", amount: String(b.balance), details: "", comments: "" },
        submit: (v) => checkOutAction(slug, { id: b.id, payment: v as Parameters<typeof checkOutAction>[1]["payment"] }),
      });
    },
    cancel: (b: Booking, status: "Cancelled" | "No Show") => form({
      title: status === "No Show" ? "No Show" : "Cancel booking", values: { comments: "" }, fields: [{ key: "comments", label: "Comments" }], done: h.changed,
      note: `${b.guestName}, ${showDay(b.checkIn)} to ${showDay(b.checkOut)}. The room becomes available again.${b.paid ? ` ${money(b.paid, h.hotel.currency)} was already paid. That payment stays in the reports.` : ""}`,
      submit: (v) => closeBookingAction(slug, { id: b.id, status, comments: String(v.comments) }),
    }),
    addService: (b: Booking) => form({
      title: "Add Service", values: { name: SERVICES[0], qty: "1", amount: "" }, done: h.changed,
      fields: [{ key: "name", label: "Name", kind: "select", options: SERVICES }, { key: "qty", label: "Qty", kind: "number" }, { key: "amount", label: `Amount for one (${h.hotel.currency})`, kind: "number" }],
      submit: (v, once) => addServiceAction(slug, { id: b.id, service: { ...v, once } as Parameters<typeof addServiceAction>[1]["service"] }),
    }),
    exchange: async (b: Booking) => {
      const r = await attempt(() => exchangeOptionsAction(slug, { id: b.id }));
      if (!r.ok) return say(r.error);
      if (!r.data.length) return say("No room is available");
      form({
        title: "Exchange Room", note: `${b.guestName} is in room ${b.roomNo}. The rate stays ${num(b.rate)}.`, values: { roomId: r.data[0].id }, done: h.changed,
        fields: [{ key: "roomId", label: "Room No", kind: "select", options: r.data.map((x) => ({ value: x.id, label: `${x.number} ${x.roomType}` })) }],
        submit: (v) => exchangeRoomAction(slug, { id: b.id, roomId: String(v.roomId) }),
      });
    },
  };
}

const List = ({ rows }: { rows: [string, string | number][] }) => (
  <>{rows.map(([k, v]) => <div key={k} className="kv"><span>{k}</span><strong style={{ fontWeight: 500, overflowWrap: "anywhere" }}>: {v}</strong></div>)}</>
);

export function BookingPopup({ id, close }: { id: string; close: () => void }) {
  const h = useHotel(), a = useBookingActions(), { data: d, error } = useLoad(() => getBookingAction(h.hotel.slug, { id }), `${id} ${h.version}`), b = d?.booking;
  if (!d || !b) return <Dialog label="Booking" onClose={close} light outside width={800}><p className="note" role={error ? "alert" : undefined}>{error ?? "Loading..."}</p>{error && <div className="row end"><button type="button" className="btn" onClick={close}>← Back</button></div>}</Dialog>;
  const edit = h.can("Reservation", "edit"), coming = b.status === "Assigned" || b.status === "Unassigned", here = b.status === "Checked in", closed = b.status === "Cancelled" || b.status === "No Show", late = lateNights(b, h.today());
  const buttons: [string, () => void, boolean][] = [
    ["Check in", () => a.checkIn(b), coming && edit],
    ["Edit", () => h.editBooking(id), edit && !closed],
    ["Invoice", () => h.openDocument("Invoice", d), !closed],
    ["Add Service", () => a.addService(b), here && edit],
    ["Add Payment", () => h.payFor(b), !closed && b.balance > 0 && h.can("Payments", "add")],
    ["Check out", () => a.checkOut(b), here && edit],
    ["Exchange Room", () => a.exchange(b), (here || b.status === "Assigned") && edit],
    ["Edit Invoice", () => h.editBooking(id, "Services"), b.status === "Checked out" && edit],
    ["No Show", () => a.cancel(b, "No Show"), coming && b.checkIn <= h.today() && h.can("Reservation", "del")],
    ["Cancel booking", () => a.cancel(b, "Cancelled"), coming && h.can("Reservation", "del")],
    ["← Back", close, true],
  ];
  return (
    <Dialog label="Booking" onClose={close} light outside width={800} className="dlg pop">
      <div style={{ background: "#fff" }}>
        {error && <p className="note err" role="alert" style={{ margin: 0 }}>{error}</p>}
        <div style={{ padding: "6px 10px 12px", background: "#37799d", color: "#fff" }}>
          <div className="row between">
            <strong className="row" style={{ fontSize: 19, fontWeight: 500, gap: 6 }}><Icon name="people" size={20} />{b.guestName}</strong>
            <button type="button" onClick={() => h.openLogs(id)} style={{ minHeight: 34, border: 0, background: "none", color: "#fff", textDecoration: "underline", fontSize: 13, cursor: "pointer" }}>Logs</button>
          </div>
          <div className="two" style={{ gap: 4, fontSize: 14 }}><span className="row" style={{ gap: 6 }}><Icon name="phone" size={15} />{b.phone}</span><span className="row" style={{ gap: 6 }}><Icon name="mail" size={15} />{b.email}</span></div>
        </div>
        <div className="two">
          <div style={{ padding: "13px 11px 4px", borderRight: "1px solid #ddd" }}><List rows={[["Checkin", showDay(b.checkIn)], ["Checkout", showDay(b.checkOut) + (late ? ` (${late} ${late === 1 ? "night" : "nights"} late, charged)` : "")], ["Channel", "PMS"], ["Room Type", b.roomType], ["Room Number", b.roomNo ?? "-"], ["No. of guest", b.pax], ["Meal Plan", b.mealPlan], ["Payment Mode", b.paymentMode]]} /></div>
          <div style={{ padding: "13px 11px 4px" }}><List rows={[["Booking ID", b.ref], ["Booking Date", showTime(b.bookedAt, h.hotel.timeZone)], ["Booked By", b.bookedBy], ["Segment", b.segment], ["Bill To", b.billTo], ["Special Request", b.specialRequest], ["Status", lookOf(b, h.today())]]} /></div>
        </div>
        <div className="two" style={{ padding: "6px 11px", background: "#0b5069", color: "#fff", fontSize: 17, fontWeight: 500 }}><span>Amount&nbsp;&nbsp; : {num(b.total)}</span><span>Balance&nbsp;&nbsp; : {num(b.balance)}</span></div>
      </div>
      <div className="popb" style={{ padding: "5px 14px", display: "flex", flexDirection: "column", gap: 8 }}>
        {buttons.filter((x) => x[2]).map(([t, go]) => <button key={t} type="button" className="btn lite" onClick={go} disabled={a.busy} style={{ minHeight: 32, fontSize: 13 }}>{t}</button>)}
      </div>
    </Dialog>
  );
}
