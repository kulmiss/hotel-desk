"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { addDays, isDay } from "@/lib/dates";
import { askServer } from "@/lib/online";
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
export function DayPicker({ day, go }: { day: string; go: (d: string) => void }) {
  // the box is ahead of the page while it loads, so a page that arrives late never changes a half-typed date or a quick click
  const [typed, setTyped] = useState(day), [loading, start] = useTransition();
  if (!loading && isDay(typed) && typed !== day) setTyped(day);
  const to = (d: string) => { setTyped(d); if (isDay(d)) start(() => go(d)); }, step = (n: number) => to(addDays(isDay(typed) ? typed : day, n));
  return <div className="row" style={{ gap: 4, flexWrap: "nowrap" }}>
    <button type="button" className="ar" aria-label="Previous day" onClick={() => step(-1)}>‹</button>
    <input className="in" aria-label="Date" type="date" value={typed} onChange={(e) => to(e.target.value)} onBlur={() => { if (!isDay(typed)) setTyped(day); }} style={{ width: 150 }} />
    <button type="button" className="ar" aria-label="Next day" onClick={() => step(1)}>›</button>
  </div>;
}

/** When this page last got everything from the server. Going to another screen does not renew the rooms and rates. */
let renewed = Date.now();
/** The server that this page came from. */
let server = "";
/** Several people work at the same desk, so their changes, and a new Rate, show within a minute. */
export function useLiveRefresh() {
  const router = useRouter();
  useEffect(() => {
    let live = true;
    // a refresh without internet would replace the screen, and everything typed on it, with the browser's error page
    const go = async () => {
      if (document.visibilityState !== "visible") return;
      const now = await askServer();
      if (!now || !live) return;
      // after an update the browser loads the whole page again, and after 12 hours it goes to Sign In: not while somebody types in a window
      if (((server && now.since !== server) || !now.signedIn) && document.querySelector("dialog[open]")) return;
      server = now.since;
      renewed = Date.now();
      router.refresh();
    };
    if (!server) askServer().then((now) => { server ||= now?.since ?? ""; });
    if (Date.now() - renewed > 60_000) go();
    const t = setInterval(go, 60_000);
    document.addEventListener("visibilitychange", go);
    return () => { live = false; clearInterval(t); document.removeEventListener("visibilitychange", go); };
  }, [router]);
}
export function LiveRefresh() {
  useLiveRefresh();
  return null;
}
