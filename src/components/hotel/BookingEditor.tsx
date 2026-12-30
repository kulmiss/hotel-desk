"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { availableRoomsAction, createBookingAction, deleteServiceAction, editBookingAction, findGuestsAction, getBookingAction, setDiscountAction, uploadPhotoAction } from "@/actions/hotel";
import { DataTable } from "@/components/DataTable";
import { attempt, keepTrying, Dialog, Fields, useUI, type FieldDef, type Values } from "@/components/ui";
import { APP_NAME, GENDERS, ID_TYPES, MEAL_PLANS, PAYMENT_MODES, SEGMENTS } from "@/config/app";
import { addDays, daysBetween, isDay, showDay, showTime } from "@/lib/dates";
import { money, num, round2 } from "@/lib/money";
import { smallEnough } from "@/lib/picture";
import { lateNights, type BookingDetail, type Guest, type Service } from "@/lib/types";
import { useBookingActions } from "./BookingPopup";
import { documentLines } from "./BookingDocument";
import { useHotel, type Preset } from "./HotelProvider";
import { useLoad } from "./useLoad";

export type EditorTab = "Edit Stay" | "Services" | "Payments";

export function BookingEditor({ id, firstTab, preset, close }: { id: string | null; firstTab: EditorTab; preset?: Preset; close: () => void }) {
  const h = useHotel(), [tab, setTab] = useState<EditorTab>(firstTab);
  const { data: d, error } = useLoad<BookingDetail | undefined>(async () => (id ? getBookingAction(h.hotel.slug, { id }) : { ok: true as const, data: undefined }), `${id} ${h.version}`);
  const tabs: EditorTab[] = id ? (["Edit Stay", "Services", "Payments"] as const).filter((t) => t !== "Payments" || h.can("Payments")) : ["Edit Stay"];
  return (
    <Dialog label={id ? "Edit booking" : "New Reservation"} onClose={close} width={1060}>
      <div className="row between">
        <div className="row" style={{ gap: 0 }}>{tabs.map((t) => <button key={t} type="button" className="tabx" aria-pressed={t === tab} onClick={() => setTab(t)}>{id ? t : preset?.complimentary ? "Complimentary" : "New Reservation"}</button>)}</div>
        <div className="row" style={{ gap: 5 }}>
          {d && <><button type="button" className="btn" onClick={() => h.openDocument("Booking Voucher", d)}>Booking Voucher</button><button type="button" className="btn" onClick={() => h.openDocument("Invoice", d)}>Invoice</button></>}
          <button type="button" className="btn" onClick={close}>← Back</button>
        </div>
      </div>
      {d && error && <p className="note err" role="alert">{error}</p>}
      {id && !d ? <p className="note" role={error ? "alert" : undefined}>{error ?? "Loading..."}</p> : (
        <>
          {/* stays mounted, so typed text is not lost when looking at another tab */}
          <div hidden={tab !== "Edit Stay"}><StayForm d={d} preset={preset} close={close} showServices={() => setTab("Services")} /></div>
          {d && tab === "Services" && <Services d={d} />}
          {d && tab === "Payments" && <Payments d={d} />}
        </>
      )}
    </Dialog>
  );
}

const GUEST_FIELDS: FieldDef[] = [
  { key: "name", label: "Name:", placeholder: "Name", list: "known-guests" }, { key: "email", label: "Email:", kind: "email" }, { key: "phone", label: "Phone:", kind: "tel" }, { key: "dateOfBirth", label: "Date of Birth:", kind: "date" },
  { key: "gender", label: "Gender:", kind: "select", options: GENDERS }, { key: "vip", label: "VIP Guest", kind: "check" }, { key: "country", label: "Country" }, { key: "state", label: "State" }, { key: "city", label: "City" }, { key: "zip", label: "Zip" },
  { key: "address", label: "Address" }, { key: "specialRequest", label: "Special Request" }, { key: "idType", label: "Identity", kind: "select", options: ID_TYPES }, { key: "idNumber", label: "ID detail" },
];
export const guestValues = (g?: Partial<Guest>): Values => ({
  name: g?.name ?? "", email: g?.email ?? "", phone: g?.phone ?? "", dateOfBirth: g?.dateOfBirth ?? "", gender: g?.gender ?? "", vip: g?.vip ?? false, country: g?.country ?? "", state: g?.state ?? "",
  city: g?.city ?? "", zip: g?.zip ?? "", address: g?.address ?? "", idType: g?.idType ?? "", idNumber: g?.idNumber ?? "",
});
const pickGuest = (v: Values) => Object.fromEntries(Object.keys(guestValues()).map((k) => [k, v[k]]));

function StayForm({ d, preset, close, showServices }: { d?: BookingDetail; preset?: Preset; close: () => void; showServices: () => void }) {
  const h = useHotel(), { say, form } = useUI(), b = d?.booking, slug = h.hotel.slug, file = useRef<HTMLInputElement>(null);
  const [v, setV] = useState<Values>(() => {
    if (b) return { ...guestValues(d.guest), checkIn: b.checkIn, checkOut: b.checkOut, roomTypeId: b.roomTypeId, roomId: b.roomId ?? "", mealPlan: b.mealPlan, pax: String(b.pax), segment: b.segment, billTo: b.billTo, paymentMode: b.paymentMode, rate: String(b.rate), specialRequest: b.specialRequest };
    const type = h.types.find((t) => t.rooms.some((r) => r.id === preset?.roomId)) ?? h.types.find((t) => t.rooms.length)!, checkIn = preset?.checkIn ?? h.today();
    return { ...guestValues(), checkIn, checkOut: addDays(checkIn, 1), roomTypeId: type.id, roomId: preset?.roomId ?? "", mealPlan: "CP", pax: "1", segment: "Walk-in", billTo: "", paymentMode: "Pay at Hotel", rate: preset?.complimentary ? "0" : String(type.rate), specialRequest: "" };
  });
  const [seen] = useState(b && { checkIn: b.checkIn, checkOut: b.checkOut, roomTypeId: b.roomTypeId, roomId: b.roomId, rate: b.rate });
  const [was] = useState(b && { pax: b.pax, mealPlan: b.mealPlan, segment: b.segment, paymentMode: b.paymentMode, billTo: b.billTo, specialRequest: b.specialRequest, guest: guestValues(d.guest), extraGuests: d.extraGuests.map(({ name, idNumber }) => ({ name, idNumber })) } as Parameters<typeof editBookingAction>[1]["was"]);
  const [extra, setExtra] = useState(d?.extraGuests.map(({ name, idNumber }) => ({ name, idNumber })) ?? []);
  const [got, setGot] = useState<{ asked: string; rooms: { id: string; number: number }[] } | null>(null), [badNights, setBadNights] = useState<string | null>(null), [known, setKnown] = useState<Guest[]>([]), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  // the same for every try, so a booking whose answer was lost is not made twice
  const [once] = useState(() => crypto.randomUUID?.());
  const here = b?.status === "Checked in", gone = b?.status === "Checked out", locked = here || gone;
  const from = String(v.checkIn), to = String(v.checkOut), typeId = String(v.roomTypeId), datesOk = isDay(from) && isDay(to) && from < to, nights = datesOk ? daysBetween(from, to) : 0;
  // rooms that were free for another type or other dates are not offered while the new list still loads
  const asked = `${typeId} ${from} ${to}`, free = got?.asked === asked ? got.rooms : null;

  useEffect(() => {
    if (locked || !datesOk) return;
    let live = true;
    keepTrying(() => availableRoomsAction(slug, { typeId, from, to, skipBooking: b?.id ?? null }), () => live).then((r) => {
      if (!live || !r.ok) return;
      setGot({ asked: `${typeId} ${from} ${to}`, rooms: r.data });
      setV((o) => (o.roomId && !r.data.some((x) => x.id === o.roomId) ? { ...o, roomId: "" } : o));
    });
    return () => { live = false; };
  }, [slug, typeId, from, to, datesOk, locked, b?.id]);

  const name = String(v.name).trim();
  useEffect(() => {
    if (b || name.length < 2) return;
    const t = setTimeout(async () => { const r = await attempt(() => findGuestsAction(slug, { q: name })); if (r.ok) setKnown(r.data); }, 300);
    return () => clearTimeout(t);
  }, [slug, name, b]);

  const set = (key: string, value: string | boolean) => {
    setError("");
    // Nights can be emptied while another number is typed
    if (key === "nights") setBadNights(+value > 0 ? null : String(value));
    if (key === "checkIn" || key === "checkOut") setBadNights(null);
    setV((o) => {
      const n = { ...o, [key]: value };
      if (key === "roomTypeId") {
        n.roomId = "";
        if (!preset?.complimentary && !b?.complimentary) n.rate = String(h.types.find((t) => t.id === value)?.rate ?? o.rate);
      }
      if (key === "checkIn" && isDay(value) && isDay(o.checkOut) && String(o.checkOut) <= value) n.checkOut = addDays(value, 1);
      if (key === "nights" && isDay(o.checkIn) && +value > 0) n.checkOut = addDays(o.checkIn, Math.min(365, Math.floor(+value)));
      // choosing a suggestion fills in what we know about that guest
      const g = key === "name" && known.find((x) => suggestion(x) === value);
      return g ? { ...n, ...guestValues(g) } : n;
    });
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (badNights !== null) return setError("Enter Nights");
    if (!name) return setError("Name is required");
    const input = { ...v, extraGuests: extra, complimentary: b?.complimentary ?? !!preset?.complimentary, guest: pickGuest(v) } as unknown as Parameters<typeof createBookingAction>[1];
    setBusy(true);
    setError("");
    const r = b ? await attempt(() => editBookingAction(slug, { id: b.id, booking: input, seen, was })) : await attempt(() => createBookingAction(slug, { ...input, once }));
    setBusy(false);
    if (!r.ok) return setError(r.error);
    say(r.message ?? "Saved");
    close();
    h.changed();
    if (!b && typeof r.data === "string") h.openBooking(r.data);
  };
  const upload = async (f?: File) => {
    if (!f || !d) return;
    const picture = await smallEnough(f);
    if (!picture) return say("The picture can be at most 4 MB");
    const data = new FormData();
    data.set("file", picture);
    const r = await attempt(() => uploadPhotoAction(slug, d.guest.id, data));
    say(r.ok ? r.message! : r.error);
    if (r.ok) h.changed();
  };
  const current = h.types.flatMap((t) => t.rooms).find((r) => r.id === b?.roomId) ?? (b?.roomId ? { id: b.roomId, number: b.roomNo! } : undefined);
  const everyRoom = h.types.flatMap((t) => t.rooms.map((r) => ({ ...r, typeId: t.id }))), chosen = everyRoom.find((r) => r.id === v.roomId);
  // the room this window started with, when it is taken on the new dates
  const lost = !locked && datesOk && free && !v.roomId ? everyRoom.find((r) => r.id === (b?.roomId ?? preset?.roomId) && r.typeId === typeId && !free.some((x) => x.id === r.id)) : undefined;
  const rooms = locked && current ? [current] : free ?? (chosen ? [chosen] : []), currency = h.hotel.currency;
  // counted from the date in the form, so a new Check-Out Date shows at once
  const late = here && datesOk ? lateNights({ status: b!.status, checkOut: to }, h.today()) : 0;
  const total = round2(Math.max(0, (+v.rate || 0) * (gone ? b!.nights : nights + late) + (b ? b.services - b.discount : 0)));
  const stay: FieldDef[] = [
    { key: "checkIn", label: "Check-In Date:", kind: "date", disabled: locked }, { key: "checkOut", label: "Check-Out Date:", kind: "date", disabled: gone }, { key: "nights", label: "Nights:", kind: "number", disabled: gone },
    { key: "roomTypeId", label: "Room Type:", kind: "select", disabled: locked, options: h.types.filter((t) => t.rooms.length || t.id === b?.roomTypeId).map((t) => ({ value: t.id, label: t.name })) },
    { key: "roomId", label: "Room No:", kind: "select", disabled: locked, options: [...(locked ? [] : [""]), ...rooms.map((r) => ({ value: r.id, label: String(r.number) }))] },
    { key: "mealPlan", label: "Rate Plan:", kind: "select", options: MEAL_PLANS }, { key: "pax", label: "#Guest:", kind: "number" }, { key: "by", label: "Booked By:", disabled: true }, { key: "segment", label: "Segment:", kind: "select", options: SEGMENTS },
    { key: "channel", label: "Channel:", disabled: true }, { key: "billTo", label: "Bill To:", placeholder: name }, { key: "paymentMode", label: "Payment Mode:", kind: "select", options: PAYMENT_MODES }, { key: "rate", label: `Per day avg Rate (${currency}):`, kind: "number" },
  ];
  const mail = () => {
    if (!v.email) return say("Enter the guest's Email first");
    const lines = documentLines("Booking Voucher", d!, currency, h.hotel.timeZone).map(([k, x]) => `${k}: ${x}`);
    location.href = `mailto:${encodeURIComponent(String(v.email))}?subject=${encodeURIComponent(`${h.hotel.name}: booking ${b!.ref}`)}&body=${encodeURIComponent([`Dear ${b!.guestName},`, "", `Booking ID: ${b!.ref}`, `Checkin: ${showDay(b!.checkIn)}`, `Checkout: ${showDay(b!.checkOut)}`, `Room Type: ${b!.roomType}`, "", ...lines, "", h.hotel.name].join("\n"))}`;
  };
  return (
    <form className="stack" onSubmit={submit} noValidate style={{ gap: 18 }}>
      <div style={{ textAlign: "end" }}>Total Amount : <strong>{money(total)}</strong></div>
      <Fields defs={stay} values={{ ...v, nights: badNights ?? String(gone ? b!.nights : nights || ""), by: b?.bookedBy ?? h.username, channel: "PMS" }} set={set} width={122} />
      {late > 0 && <p className="note err" role="status">This guest is {late} {late === 1 ? "night" : "nights"} late to leave. The late nights are on the bill at the same rate.</p>}
      {lost && free!.length > 0 && <p className="note err" role="status">Room {lost.number} is not free for these dates. Choose another Room No, or save without one.</p>}
      {!locked && datesOk && free && !free.length && <p className="note mut">No room of this type is free for these dates. You can save without a Room No and choose it later.</p>}
      <div className="row between" style={{ padding: "6px 9px", background: "#d9d9d9", boxShadow: "0 1px 4px rgba(0,0,0,.35)" }}>
        <h2 className="h1" style={{ fontSize: 19 }}>Guest Details</h2>
        <div className="row">
          {b && <button type="button" className="btn gray" onClick={showServices}>Edit Invoice</button>}
          <button type="button" className="btn gray" onClick={() => form({
            title: "Additional Guests", values: { name: "", idNumber: "" }, fields: [{ key: "name", label: "Name" }, { key: "idNumber", label: "ID detail" }],
            submit: (x) => {
              if (!String(x.name).trim()) return { ok: false, error: "Name is required" };
              setExtra((o) => [...o, { name: String(x.name).trim(), idNumber: String(x.idNumber).trim() }]);
              setV((o) => ({ ...o, pax: String(Math.max(+o.pax || 1, extra.length + 2)) }));
              return { ok: true, message: "Press Submit to save the added guest", data: undefined };
            },
          })}>Additional Guests</button>
        </div>
      </div>
      <datalist id="known-guests">{known.map((g) => <option key={g.id} value={suggestion(g)} />)}</datalist>
      <Fields defs={GUEST_FIELDS} values={v} set={set} width={150} />
      {extra.length > 0 && <div className="row"><span>Additional Guests:</span>{extra.map((g, i) => <span key={i} className="chip" style={{ background: "#e2e2e2" }}>{[g.name, g.idNumber].filter(Boolean).join(", ")} <button type="button" className="dt-l" aria-label={`Remove ${g.name}`} onClick={() => setExtra(extra.filter((_, j) => j !== i))}>✕</button></span>)}</div>}
      {d && (
        <div className="row"><span>Photo Id</span>
          <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" hidden aria-label="Photo Id" onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} />
          <button type="button" className="btn" onClick={() => file.current?.click()}>Upload</button>
          {d.guest.hasPhoto && <a href={`/h/${slug}/guests/${d.guest.id}/photo`} target="_blank" rel="noreferrer">View</a>}
        </div>
      )}
      {error && <p role="alert" className="err">{error}</p>}
      <div className="row between">
        <div className="row">
          {d && <>
            <button type="button" className="btn" onClick={() => h.openDocument("Guest Registration Card", d)}>Guest Registration Card</button><button type="button" className="btn" onClick={() => h.openDocument("Room Voucher", d)}>Room Voucher</button>
            <button type="button" className="btn" title={`Opens your email app. ${APP_NAME} does not send it by itself.`} onClick={mail}>Send Email</button><button type="button" className="btn" onClick={() => h.openLogs(b!.id)}>Logs</button>
          </>}
          <button type="button" className="btn gray" onClick={close}>Cancel</button>
        </div>
        <button type="submit" className="btn" disabled={busy}>{busy ? "Saving..." : "Submit"}</button>
      </div>
    </form>
  );
}
const suggestion = (g: Guest) => [g.name, g.phone].filter(Boolean).join(", ");

const Balance = ({ d }: { d: BookingDetail }) => <span style={{ fontSize: 16 }}>Balance : <span style={{ color: "#c2183c" }}>{money(d.booking.balance, useHotel().hotel.currency)}</span></span>;

function Services({ d }: { d: BookingDetail }) {
  const h = useHotel(), { say } = useUI(), a = useBookingActions(), b = d.booking, slug = h.hotel.slug, edit = h.can("Reservation", "edit"), c = h.hotel.currency;
  const [discount, setDiscount] = useState<Values>({ value: "", type: "Amount" });
  type Row = Service & { category: string };
  const rows: Row[] = [...Array.from({ length: b.nights }, (_, i) => ({ id: `night-${i}`, serviceDate: addDays(b.checkIn, i), name: "Room Charges", qty: 1, amount: b.rate, category: "Rooms" })), ...d.services.map((s) => ({ ...s, category: "Services" }))];
  const run = async (work: () => ReturnType<typeof setDiscountAction>) => { const r = await attempt(work); say(r.ok ? r.message! : r.error); if (r.ok) h.changed(); return r.ok; };
  return (
    <div className="stack">
      <DataTable title={`Services ${b.ref}`} size={5} rows={rows} rowKey={(r) => r.id} columns={[
        { label: "Date", value: (r) => r.serviceDate, show: (r) => showDay(r.serviceDate) }, { label: "Category", value: (r) => r.category, pick: true }, { label: "Name", value: (r) => r.name }, { label: "Qty", value: (r) => r.qty, sum: true },
        { label: `Amount for one (${c})`, value: (r) => r.amount, numeric: true }, { label: `Total Amount (${c})`, value: (r) => round2(r.qty * r.amount), sum: true },
      ]} actions={(r) => [{ label: "Delete", icon: "trash", disabled: !edit || r.category === "Rooms", onClick: () => run(() => deleteServiceAction(slug, { id: b.id, serviceId: r.id })) }]} />
      <div className="row between">{edit && ["Checked in", "Checked out"].includes(b.status) ? <button type="button" className="btn" onClick={() => a.addService(b)}>Add Service</button> : <span />}<Balance d={d} /></div>
      {edit && (
        <div className="row" style={{ alignItems: "end" }}>
          <div style={{ flex: "0 1 320px" }}><Fields width={130} defs={[{ key: "value", label: "Discount", kind: "number" }, { key: "type", label: "Type", kind: "select", options: ["Amount", "Percent"] }]} values={discount} set={(k, x) => setDiscount({ ...discount, [k]: x })} /></div>
          <button type="button" className="btn" onClick={async () => { if (!(+discount.value > 0)) return say("Enter a Discount"); if (await run(() => setDiscountAction(slug, { id: b.id, value: String(discount.value), type: discount.type as "Amount" }))) setDiscount({ ...discount, value: "" }); }}>Apply</button>
          <button type="button" className="btn gray" disabled={!b.discount} onClick={() => run(() => setDiscountAction(slug, { id: b.id, value: 0, type: "Amount" }))}>Undo</button>
          {b.discount > 0 && <span style={{ paddingBottom: 9 }}>Discount now: {num(b.discount)}</span>}
        </div>
      )}
    </div>
  );
}

function Payments({ d }: { d: BookingDetail }) {
  const h = useHotel(), b = d.booking, c = h.hotel.currency, receipt = () => h.openDocument("Receipt", d);
  return (
    <div className="stack">
      <DataTable title={`Payments ${b.ref}`} size={5} rows={d.payments} rowKey={(p) => p.id} columns={[
        { label: "Date", value: (p) => p.paidAt, show: (p) => showTime(p.paidAt, h.hotel.timeZone) }, { label: "Receipt No.", value: (p) => p.receiptNo, show: (p) => String(p.receiptNo) }, { label: "Type of Payment", value: (p) => p.type, pick: true },
        { label: `Amount (${c})`, value: (p) => p.amount, sum: true }, { label: "Payment Details", value: (p) => p.details }, { label: "Comments", value: (p) => p.comments }, { label: "Changed By", value: (p) => p.createdBy },
      ]} actions={() => [{ label: "Receipt", icon: "eye", onClick: receipt }]} />
      <div className="row between"><div className="row"><button type="button" className="btn" onClick={receipt}>Receipt</button>{h.can("Payments", "add") && <button type="button" className="btn" onClick={() => h.payFor(b)}>Add Payment</button>}</div><Balance d={d} /></div>
    </div>
  );
}
