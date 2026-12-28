import type { Metadata } from "next";
import type { ReactNode } from "react";
import { requireHotel } from "@/server/session";
import { dashboard } from "@/server/services/reports";
import { Chart } from "@/components/Chart";
import { LiveRefresh } from "@/components/hotel/bits";
import { PageHead } from "@/components/PageHead";
import { monthName, showDay } from "@/lib/dates";
import { num } from "@/lib/money";
import { NoRooms } from "./NoRooms";

export const metadata: Metadata = { title: "Dashboard" };

const Card = ({ title, children }: { title: string; children: ReactNode }) => <section className="card big"><h2>{title}</h2><div>{children}</div></section>;
const Big = ({ lead, colour, value, sub }: { lead?: string; colour?: string; value?: string; sub?: string }) => (
  <><div style={{ fontSize: 34, lineHeight: 1.2 }}><span style={{ color: colour }}>{lead}</span> {value}</div><div className="mut" style={{ fontSize: 14, marginTop: 6 }}>{sub}</div></>
);
const List = ({ rows }: { rows: [string, number][] }) => <>{rows.map(([t, v]) => <div key={t} style={{ fontSize: 18, lineHeight: 1.45, color: "#6b6b6b", fontWeight: 500, textAlign: "start" }}>{t} - <strong style={{ color: "#7a1515" }}>{v}</strong></div>)}</>;

export default async function DashboardPage({ params }: PageProps<"/h/[hotel]/dashboard">) {
  const ctx = await requireHotel((await params).hotel, "Dashboard"), d = await dashboard(ctx), c = ctx.hotel.currency;
  return (
    <>
      <LiveRefresh />
      <PageHead title="Dashboard"><span className="mut">{showDay(d.today)}</span></PageHead>
      {!d.rooms && <NoRooms />}
      <div className="stack" style={{ background: "#eee", padding: 12, gap: 12 }}>
        <div className="d3">
          <Card title="Occupancy (today)"><Big lead={`${d.rooms ? Math.round((d.inHouse / d.rooms) * 100) : 0} %`} colour="#17804f" sub={`${d.inHouse} of ${d.rooms} rooms`} /></Card>
          <Card title="ADR (today)"><Big lead={c} colour="#7a0c0c" value={num(d.adr)} /></Card>
          <Card title="Arrival"><Big value={String(d.arrivals.total)} sub={`${d.arrivals.done} Checked in, ${d.arrivals.total - d.arrivals.done} not yet`} /></Card>
          <Card title="Checkout"><Big value={String(d.departures.total)} sub={`${d.departures.done} Checked out, ${d.departures.total - d.departures.done} Checking out`} /></Card>
          <Card title="Room Status"><List rows={[["Occupied", d.counts.occupied], ["Complimentary", d.counts.complimentary], ["Assigned", d.counts.assigned], ["Available", d.counts.available], ["Maintenance", d.counts.maintenance]]} /></Card>
          <Card title="Available Rooms"><List rows={d.freeByType.map((t) => [t.name, t.free])} /></Card>
        </div>
        <div className="d2">
          <Card title="Revenue (today)"><Big lead={c} colour="#1f7a10" value={num(d.received)} sub="Payments received" /></Card>
          <Card title="Balance (Payments)"><Big lead={c} colour="#1f7a10" value={num(d.balance)} sub="From guests in the hotel now" /></Card>
        </div>
        <Chart title="Revenue Yearly" width={1100} labels={d.revenue.map((_, i) => monthName(i))} series={[{ name: d.year, colour: "#3f87ad", values: d.revenue }]} />
      </div>
    </>
  );
}
