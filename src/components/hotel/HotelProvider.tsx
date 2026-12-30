"use client";
import { usePathname } from "next/navigation";
import { createContext, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { addPaymentAction, createManyAction, getBookingAction, outOfOrderAction, unpaidAction } from "@/actions/hotel";
import { attempt, useUI, type FieldDef } from "@/components/ui";
import { PAYMENT_TYPES } from "@/config/app";
import { addDays, dayIn } from "@/lib/dates";
import { money } from "@/lib/money";
import { allRooms } from "@/lib/occupancy";
import { allows, type Action, type Module, type Permissions } from "@/lib/permissions";
import type { Booking, BookingDetail, RoomType } from "@/lib/types";
import { BookingEditor, type EditorTab } from "./BookingEditor";
import { BookingPopup } from "./BookingPopup";
import { BookingDocument, type DocumentTitle } from "./BookingDocument";
import { BookingLogsWindow, GuestStaysWindow } from "./tables";

export type HotelInfo = { slug: string; name: string; city: string; phone: string; currency: string; timeZone: string };
export type Preset = { roomId?: string; checkIn?: string; complimentary?: boolean };
type Window =
  | { k: "popup"; id: string } | { k: "editor"; id: string | null; tab: EditorTab; preset?: Preset }
  | { k: "document"; title: DocumentTitle; detail: BookingDetail } | { k: "logs"; id: string } | { k: "stays"; id: string; name: string };

type HotelUI = {
  hotel: HotelInfo; username: string; types: RoomType[]; can: (m: Module, a?: Action) => boolean; today: () => string; now: () => Date;
  /** Goes up after every change, so open windows load their booking again. */
  version: number; changed: () => void;
  openBooking: (id: string) => void; editBooking: (id: string, tab?: EditorTab) => void; newBooking: (p?: Preset) => void;
  openDocument: (title: DocumentTitle, detail: Pick<BookingDetail, "booking">) => void; openReceipt: (bookingId: string) => void;
  openLogs: (id: string) => void; openStays: (g: { id: string; name: string }) => void;
  payFor: (b: Pick<Booking, "id" | "balance">) => void; payAny: () => void; many: (kind: "Multi Booking" | "Groups") => void; outOfOrder: () => void;
};
const Context = createContext<HotelUI | null>(null);
export const useHotel = () => useContext(Context)!;

export const paymentFields: FieldDef[] = [
  { key: "type", label: "Type of Payment", kind: "select", options: PAYMENT_TYPES }, { key: "amount", label: "Amount", kind: "number" },
  { key: "details", label: "Payment Details" }, { key: "comments", label: "Comments" },
];

export function HotelProvider({ hotel, serverTime, username, permissions, types, children }: { hotel: HotelInfo; serverTime: number; username: string; permissions: Permissions; types: RoomType[]; children: ReactNode }) {
  const { say, form } = useUI(), [windows, setWindows] = useState<(Window & { key: number })[]>([]), [version, setVersion] = useState(0), next = useRef(0), loading = useRef(false);

  // the clock of a reception computer can be wrong, so the day comes from the server
  const measure = () => ({ at: serverTime, ahead: serverTime - Date.now() });
  const [clock, setClock] = useState(measure), ahead = clock.ahead;
  // measured again with every answer of the server, because the clock can be corrected while the page is open
  if (serverTime > clock.at) setClock((old) => { const now = measure(); return Math.abs(now.ahead - old.ahead) < 10_000 ? { ...now, ahead: old.ahead } : now; });

  // the browser's Back button closes the windows of the page it leaves
  const path = usePathname(), [shownOn, setShownOn] = useState(path);
  if (path !== shownOn) { setShownOn(path); setWindows([]); }

  const ui = useMemo<HotelUI>(() => {
    const open = (w: Window) => setWindows((list) => [...list, { ...w, key: ++next.current }]);
    const now = () => new Date(Date.now() + ahead), today = () => dayIn(hotel.timeZone, now()), changed = () => setVersion((v) => v + 1);
    // always the newest amounts, because another person may have added a service or a payment
    const paper = async (title: DocumentTitle, id: string) => {
      // a double click opens one window
      if (loading.current) return;
      loading.current = true;
      const r = await attempt(() => getBookingAction(hotel.slug, { id }));
      loading.current = false;
      if (r.ok) open({ k: "document", title, detail: r.data }); else say(r.error);
    };
    const ready = () => { if (types.some((t) => t.rooms.length)) return true; say("Add a Room Type first"); return false; };
    const payFor: HotelUI["payFor"] = (b) => (b.balance <= 0 ? say("This booking is fully paid") : form({
      title: "Add Payment", note: `Balance : ${money(b.balance, hotel.currency)}`, fields: paymentFields, values: { type: "Cash", amount: String(b.balance), details: "", comments: "" }, done: changed,
      submit: (v, once) => addPaymentAction(hotel.slug, { id: b.id, payment: { ...v, once } as Parameters<typeof addPaymentAction>[1]["payment"] }),
    }));
    return {
      hotel, username, types, today, now, version, changed, can: (m, a = "view") => allows(permissions, m, a),
      openBooking: (id) => open({ k: "popup", id }), editBooking: (id, tab = "Edit Stay") => open({ k: "editor", id, tab }),
      newBooking: (preset) => { if (ready()) open({ k: "editor", id: null, tab: "Edit Stay", preset }); },
      openDocument: (title, d) => paper(title, d.booking.id), openReceipt: (id) => paper("Receipt", id),
      openLogs: (id) => open({ k: "logs", id }), openStays: (g) => open({ k: "stays", ...g }), payFor,
      payAny: async () => {
        const r = await attempt(() => unpaidAction(hotel.slug, {}));
        if (!r.ok) return say(r.error);
        if (!r.data.length) return say("No balance to pay");
        const find = (id: unknown) => r.data.find((b) => b.id === id)!;
        form({
          title: "Add Payment", values: { who: r.data[0].id, type: "Cash", amount: String(r.data[0].balance), details: "", comments: "" }, done: changed,
          fields: [{ key: "who", label: "Guest", kind: "select", options: r.data.map((b) => ({ value: b.id, label: `Room ${b.roomNo}, ${b.guestName}, ${money(b.balance)}` })) }, ...paymentFields],
          auto: (v, key) => (key === "who" ? { ...v, amount: String(find(v.who).balance) } : v),
          submit: ({ who, ...v }, once) => addPaymentAction(hotel.slug, { id: String(who), payment: { ...v, once } as Parameters<typeof addPaymentAction>[1]["payment"] }),
        });
      },
      many: (kind) => {
        if (!ready()) return;
        form({
          title: kind, values: { name: "", phone: "", roomTypeId: types[0].id, rooms: "2", checkIn: today(), checkOut: addDays(today(), 1) }, done: changed,
          fields: [{ key: "name", label: kind === "Groups" ? "Group Name" : "Name" }, { key: "phone", label: "Phone", kind: "tel" }, { key: "roomTypeId", label: "Room Type", kind: "select", options: types.map((t) => ({ value: t.id, label: t.name })) },
            { key: "rooms", label: "#Rooms", kind: "number" }, { key: "checkIn", label: "Check-In Date", kind: "date" }, { key: "checkOut", label: "Check-Out Date", kind: "date" }],
          submit: (v, once) => createManyAction(hotel.slug, { ...v, kind, once } as Parameters<typeof createManyAction>[1]),
        });
      },
      outOfOrder: () => {
        if (!ready()) return;
        const rooms = allRooms(types).sort((a, b) => a.number - b.number);
        form({
          title: "Out Of Order", values: { roomId: rooms[0].id, from: today(), to: addDays(today(), 1), reason: "" }, done: changed, note: "The room can be booked again from the To Date.",
          fields: [{ key: "roomId", label: "Room No", kind: "select", options: rooms.map((r) => ({ value: r.id, label: `${r.number}, ${r.type}` })) }, { key: "from", label: "From Date", kind: "date" }, { key: "to", label: "To Date", kind: "date" }, { key: "reason", label: "Comments" }],
          submit: (v) => outOfOrderAction(hotel.slug, v as Parameters<typeof outOfOrderAction>[1]),
        });
      },
    };
  }, [hotel, ahead, username, permissions, types, version, say, form]);

  return (
    <Context.Provider value={ui}>
      {children}
      {windows.map((w) => {
        const close = () => setWindows((list) => list.filter((x) => x.key !== w.key));
        if (w.k === "popup") return <BookingPopup key={w.key} id={w.id} close={close} />;
        if (w.k === "editor") return <BookingEditor key={w.key} id={w.id} firstTab={w.tab} preset={w.preset} close={close} />;
        if (w.k === "document") return <BookingDocument key={w.key} title={w.title} detail={w.detail} close={close} />;
        if (w.k === "logs") return <BookingLogsWindow key={w.key} id={w.id} close={close} />;
        return <GuestStaysWindow key={w.key} guest={w} close={close} />;
      })}
    </Context.Provider>
  );
}
