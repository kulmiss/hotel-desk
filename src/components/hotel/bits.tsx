"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { COLOURS, type Look } from "@/lib/types";
import type { Counts as RoomCounts } from "@/lib/occupancy";
import { useHotel } from "./HotelProvider";

const LEGEND: Look[] = ["Assigned", "Checked in", "Checking out", "Checked out", "Maintenance", "Complimentary"];
export const Legend = () => <div className="row" style={{ gap: "5px 12px", fontSize: 13 }}>{LEGEND.map((l) => <span key={l} className="row" style={{ gap: 5 }}><span className="dot" style={{ background: COLOURS[l][0] }} />{l}</span>)}</div>;

export const Counts = ({ c }: { c: RoomCounts }) => (
  <div className="row" style={{ gap: "6px 20px" }}>{([["Guests", c.guests], ["Occupied", c.occupied], ["Available", c.available], ["Complimentary", c.complimentary], ["Maintenance", c.maintenance]] as const).map(([t, v]) => <span key={t} className="cnt"><span>{t} :</span><b>{v}</b></span>)}</div>
);

export function QuickButtons() {
  const h = useHotel();
  return (
    <>
      {h.can("Reservation", "add") && <button type="button" className="rd" aria-label="New Reservation" title="New Reservation" onClick={() => h.newBooking()}>+</button>}
      {h.can("Payments", "add") && <button type="button" className="rd" aria-label="Add Payment" title="Add Payment" onClick={h.payAny} style={{ fontSize: 17 }}>$</button>}
    </>
  );
}
export const DayPicker = ({ day, go, step }: { day: string; go: (d: string) => void; step: (n: number) => string }) => (
  <div className="row" style={{ gap: 4, flexWrap: "nowrap" }}>
    <button type="button" className="ar" aria-label="Previous day" onClick={() => go(step(-1))}>‹</button>
    <input className="in" aria-label="Date" type="date" value={day} onChange={(e) => e.target.value && go(e.target.value)} style={{ width: 150 }} />
    <button type="button" className="ar" aria-label="Next day" onClick={() => go(step(1))}>›</button>
  </div>
);

/** Several people work at the same desk, so the calendar shows their changes within a minute. */
export function useLiveRefresh() {
  const router = useRouter();
  useEffect(() => {
    const go = () => document.visibilityState === "visible" && router.refresh();
    const t = setInterval(go, 60_000);
    document.addEventListener("visibilitychange", go);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", go); };
  }, [router]);
}
export function LiveRefresh() {
  useLiveRefresh();
  return null;
}
