"use client";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { endOutOfOrderAction } from "@/actions/hotel";
import { Icon } from "@/components/Icon";
import { Counts, DayPicker, Legend, QuickButtons, useLiveRefresh } from "@/components/hotel/bits";
import { useHotel } from "@/components/hotel/HotelProvider";
import { useUI } from "@/components/ui";
import { addDays, daysBetween, shortDay, showDay, showTime, weekday } from "@/lib/dates";
import { money } from "@/lib/money";
import { allRooms, countRooms, maintenanceOn, stayOn } from "@/lib/occupancy";
import { COLOURS, lookOf, type Booking, type Maintenance, type RoomType } from "@/lib/types";

const WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** When a guest left late, or on the arrival day, two bars can meet. The shorter one is drawn on top, so both can be clicked. */
const longestFirst = (list: Booking[]) => [...list].sort((a, b) => daysBetween(b.checkIn, b.checkOut) - daysBetween(a.checkIn, a.checkOut));

export function useMaintenanceInfo() {
  const h = useHotel(), { say, form } = useUI();
  return (m: Maintenance) => {
    const text = `Room ${m.roomNo} is Out Of Order until ${showDay(m.toDate)}${m.reason ? `: ${m.reason}` : ""}`;
    if (!h.can("Reservation", "edit")) return say(text);
    form({ title: "Out Of Order", note: `${text}. Is it repaired? Then it can be booked again from today.`, submitLabel: "Back in service", fields: [], values: {}, submit: () => endOutOfOrderAction(h.hotel.slug, { id: m.id }) });
  };
}

export function StayView({ start, days, today, types, bookings, maintenance }: { start: string; days: number; today: string; types: RoomType[]; bookings: Booking[]; maintenance: Maintenance[] }) {
  const h = useHotel(), { say } = useUI(), router = useRouter(), path = usePathname(), repair = useMaintenanceInfo();
  const [shut, setShut] = useState<string[]>([]), [find, setFind] = useState(false), [q, setQ] = useState("");
  useLiveRefresh();
  const go = (date: string, n = days) => router.push(`${path}?date=${date}&days=${n}`, { scroll: false });
  const list = Array.from({ length: days }, (_, i) => addDays(start, i)), ids = allRooms(types).map((r) => r.id), grid = `repeat(${days}, minmax(0, 1fr))`, words = q.trim().toLowerCase(), add = h.can("Reservation", "add");
  const row = { display: "grid", gridTemplateColumns: "126px minmax(0, 1fr)" };

  /** Bars run from noon to noon, so one guest can leave and the next arrive on the same day. A guest who left on the arrival day gets half a day. */
  const place = (from: string, to: string, half = 0.5) => {
    const a = daysBetween(start, from) + half, z = Math.max(a + 0.5, daysBetween(start, to) + half), left = Math.max(0, a), right = Math.min(days, z);
    return right > left ? { left: `${(left / days) * 100}%`, width: `${((right - left) / days) * 100}%` } : null;
  };
  return (
    <>
      <div className="ph"><h1 className="h1">Stay View</h1><Legend /><Counts c={countRooms(ids, bookings, maintenance, today, today)} /></div>
      <div className="row between">
        <div className="row" style={{ gap: 6 }}>{add && <>
          <button type="button" className="sm" onClick={() => h.newBooking()}>New Reservation</button><button type="button" className="sm" onClick={() => h.newBooking({ complimentary: true })}>Complimentary</button>
          <button type="button" className="sm" onClick={() => h.many("Groups")}>Groups</button><button type="button" className="sm" onClick={h.outOfOrder}>Out of Order</button></>}
        </div>
        <div className="row">
          {([[15, "thin"], [7, "wide"]] as const).map(([n, icon]) => <button key={n} type="button" className="sm" aria-pressed={days === n} aria-label={`${n} days`} title={`${n} days`} onClick={() => go(start, n)}><Icon name={icon} size={17} /></button>)}
          <button type="button" className="sm" aria-label="Refresh" title="Refresh" onClick={() => { setQ(""); go(today); router.refresh(); say("Stay View is up to date"); }}><Icon name="refresh" size={17} /></button>
          <button type="button" className="sm" aria-label="Search" title="Search" aria-pressed={find} onClick={() => { setFind(!find); setQ(""); }}><Icon name="search" size={17} /></button>
          {find && <input className="in" type="search" aria-label="Search guest or room" placeholder="Guest or room" value={q} autoFocus onChange={(e) => setQ(e.target.value)} style={{ width: 150 }} />}
          <QuickButtons /><DayPicker day={start} go={go} step={(n) => addDays(start, n)} />
        </div>
      </div>
      <div style={{ overflowX: "auto", background: "#fff" }}><div style={{ minWidth: days === 7 ? 760 : 1240 }}>
        <div className="top" style={{ ...row, fontSize: 14 }}><div style={{ display: "grid", placeItems: "center" }}>Rooms</div><div style={{ display: "grid", gridTemplateColumns: grid }}>{list.map((d) => <div key={d} style={{ padding: "4px 2px", textAlign: "center", borderLeft: "1px solid #8a979d", lineHeight: 1.35, background: d === today ? "#0b5069" : undefined }}>{shortDay(d)}<br />{WEEK[weekday(d)]}</div>)}</div></div>
        {types.map((t) => {
          const open = !shut.includes(t.id);
          return (
            <div key={t.id}>
              <button type="button" aria-expanded={open} onClick={() => setShut(open ? [...shut, t.id] : shut.filter((x) => x !== t.id))} style={{ display: "block", width: "100%", minHeight: 30, padding: 0, border: 0, background: "#f0f1f2", fontSize: 13.5, fontWeight: 500, color: "#333", cursor: "pointer", textAlign: "start" }}>
                <span style={{ display: "flex", gap: 8, padding: "0 8px 0 5px" }}><span>{t.name}</span><span aria-hidden="true">{open ? "⌃" : "⌄"}</span></span>
              </button>
              {open && t.rooms.map((r) => (
                <div key={r.id} style={{ ...row, borderBottom: "1px solid #e8e8e8", height: 31 }}>
                  <div style={{ paddingLeft: 5, display: "flex", alignItems: "center", fontSize: 13.5 }}>{r.number}</div>
                  <div style={{ position: "relative", display: "grid", gridTemplateColumns: grid, borderLeft: "1px solid #e8e8e8" }}>
                    {list.map((d) => {
                      const label = `New Reservation, room ${r.number}, ${showDay(d)}`, taken = !!stayOn(bookings, r.id, d, today) || !!maintenanceOn(maintenance, r.id, d);
                      return <button key={d} type="button" className="cell" aria-label={label} title={add ? label : undefined} disabled={!add} onClick={() => (taken ? say(`Room ${r.number} is not available on ${showDay(d)}`) : h.newBooking({ roomId: r.id, checkIn: d }))} />;
                    })}
                    {longestFirst(bookings.filter((b) => b.roomId === r.id)).map((b) => {
                      // a guest who is late to leave is drawn until today
                      const late = b.status === "Checked in" && b.checkOut < today, p = place(b.checkIn, late ? today : b.checkOut, 0.5);
                      if (!p) return null;
                      const look = lookOf(b, today), owes = b.status === "Checked in" && b.balance > 0;
                      return <button key={b.id} type="button" className="bar" onClick={() => h.openBooking(b.id)} title={`${b.guestName}, ${look}, ${showDay(b.checkIn)} to ${showDay(b.checkOut)}, Balance ${money(b.balance, h.hotel.currency)}`}
                        style={{ ...p, background: COLOURS[look][0], borderTopColor: owes ? "#8e1010" : COLOURS[look][0], opacity: words && !`${b.guestName} ${r.number}`.toLowerCase().includes(words) ? 0.25 : 1 }}>{b.guestName}</button>;
                    })}
                    {maintenance.filter((m) => m.roomId === r.id).map((m) => { const p = place(m.fromDate, m.toDate, 0); return p && <button key={m.id} type="button" className="bar" title={m.reason} onClick={() => repair(m)} style={{ ...p, background: COLOURS.Maintenance[0], borderTopColor: COLOURS.Maintenance[0] }}>Maintenance</button>; })}
                  </div>
                </div>
              ))}
            </div>
          );
        })}
        {!ids.length && <p style={{ margin: 0, padding: 26, textAlign: "center" }}>No rooms yet. Add them in Room Types.</p>}
        <div className="top" style={{ ...row, fontSize: 14 }}><div style={{ padding: "7px 5px" }}>Available Rooms</div><div style={{ display: "grid", gridTemplateColumns: grid }}>{list.map((d) => <div key={d} style={{ padding: "7px 2px", textAlign: "center", borderLeft: "1px solid #8a979d" }}>{countRooms(ids, bookings, maintenance, d, today).available}</div>)}</div></div>
      </div></div>
      <p style={{ margin: 0, textAlign: "right", fontSize: 13 }} suppressHydrationWarning><strong>Date:</strong> {showTime(new Date().toISOString(), h.hotel.timeZone)} | <strong>Hotel ID:</strong> {h.hotel.slug}</p>
    </>
  );
}
