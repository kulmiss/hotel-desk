"use client";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Counts, DayPicker, Legend, QuickButtons, useLiveRefresh } from "@/components/hotel/bits";
import { useHotel } from "@/components/hotel/HotelProvider";
import { useUI } from "@/components/ui";
import { addDays } from "@/lib/dates";
import { allRooms, countRooms, maintenanceOn, stayOn } from "@/lib/occupancy";
import { floorOf } from "@/lib/rooms";
import { COLOURS, lookOf, type Booking, type Look, type Maintenance, type RoomType } from "@/lib/types";
import { useMaintenanceInfo } from "../stay-view/StayView";

export function RoomsView({ day, today, types, bookings, maintenance }: { day: string; today: string; types: RoomType[]; bookings: Booking[]; maintenance: Maintenance[] }) {
  const h = useHotel(), { say } = useUI(), router = useRouter(), path = usePathname(), repair = useMaintenanceInfo(), [floors, setFloors] = useState(false), [shut, setShut] = useState<string[]>([]);
  useLiveRefresh();
  const all = allRooms(types), count = (ids: string[]) => countRooms(ids, bookings, maintenance, day, today);
  const groups = floors
    ? [...new Set(all.map((r) => floorOf(r.number)))].sort((a, b) => a - b).map((f) => ({ name: `Floor ${f}`, rooms: all.filter((r) => floorOf(r.number) === f).sort((a, b) => a.number - b.number) }))
    : types.filter((t) => t.rooms.length).map((t) => ({ name: t.name, rooms: t.rooms }));
  return (
    <>
      <div className="ph"><h1 className="h1">Rooms View</h1><Counts c={count(all.map((r) => r.id))} /></div>
      <div style={{ background: "#fff", boxShadow: "0 1px 4px rgba(0,0,0,.2)" }}>
        <div className="row between" style={{ padding: "6px 9px" }}><Legend />
          <div className="row"><button type="button" className={floors ? "btn on" : "btn"} aria-pressed={floors} onClick={() => setFloors(!floors)}>Floor View</button><QuickButtons /><DayPicker day={day} go={(d) => router.push(`${path}?date=${d}`, { scroll: false })} step={(n) => addDays(day, n)} /></div>
        </div>
        {!all.length && <p style={{ margin: 0, padding: 26, textAlign: "center" }}>No rooms yet. Add them in Room Types.</p>}
        {groups.map((g) => {
          const open = !shut.includes(g.name);
          return (
            <section key={g.name}>
              <div className="row between" style={{ background: "#f0f0f0", padding: "5px 9px 0" }}>
                <button type="button" aria-expanded={open} onClick={() => setShut(open ? [...shut, g.name] : shut.filter((x) => x !== g.name))} style={{ display: "flex", gap: 22, alignItems: "center", minHeight: 40, padding: 0, border: 0, background: "none", fontSize: 18, color: "#222", cursor: "pointer" }}>
                  <span style={{ borderBottom: "2px solid #3f87ad", padding: "5px 6px 5px 0" }}>{g.name}</span><span aria-hidden="true">{open ? "⌃" : "⌄"}</span>
                </button><Counts c={count(g.rooms.map((r) => r.id))} />
              </div>
              {open && <div style={{ display: "flex", flexWrap: "wrap", gap: "14px 22px", padding: "18px 9px 22px" }}>{g.rooms.map((r) => {
                const b = stayOn(bookings, r.id, day, today), m = maintenanceOn(maintenance, r.id, day), here = b?.status === "Checked in";
                const look: Look = here ? lookOf(b, day) : m ? "Maintenance" : b ? b.status : "Available", owes = here && b.balance > 0, colour = COLOURS[look];
                const click = () => (b && look !== "Maintenance" ? h.openBooking(b.id) : m ? repair(m) : h.can("Reservation", "add") ? h.newBooking({ roomId: r.id, checkIn: day }) : say(`Room ${r.number} is available`));
                return (
                  <button key={r.id} type="button" className="room" onClick={click} title={[look, b?.guestName].filter(Boolean).join(", ")} aria-label={[`Room ${r.number}`, look, b?.guestName].filter(Boolean).join(", ")} style={{ borderTopColor: owes ? "#8e1010" : colour[0] }}>
                    <span style={{ display: "block", padding: "5px 7px 7px", fontSize: 15, background: colour[0], color: colour[1] }}>{r.number}</span>
                    <span style={{ display: "block", padding: "8px 7px", height: 32, lineHeight: 1.3, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{look === "Maintenance" ? "Maintenance" : b?.guestName}</span>
                  </button>
                );
              })}</div>}
            </section>
          );
        })}
      </div>
    </>
  );
}
