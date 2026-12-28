"use client";
import { Chart } from "@/components/Chart";
import { DataTable, type Column } from "@/components/DataTable";
import { toPdf } from "@/components/export";
import { useHotel } from "@/components/hotel/HotelProvider";
import type { performance } from "@/lib/analytics";
import { showDay } from "@/lib/dates";
import { round2 } from "@/lib/money";
import { AnalyticsHead, type RangeInfo } from "../AnalyticsHead";

const SEGMENT = ["#cf6548", "#3f87ad", "#8a9a3b"], UNIT = { Monthly: "month", Weekly: "week", Daily: "day" };

export function Performance({ range, data: d }: { range: RangeInfo; data: ReturnType<typeof performance> }) {
  const c = useHotel().hotel.currency, unit = UNIT[range.mode], mean = round2(d.occupancy.reduce((a, b) => a + b, 0) / Math.max(1, d.occupancy.length));
  const report = () => toPdf({ title: `${range.mode} Report, ${showDay(range.from)} to ${showDay(range.to)}`, head: [range.mode === "Weekly" ? "Week from" : unit[0].toUpperCase() + unit.slice(1), "Occupancy %", `ARR (${c})`, `RevPAR (${c})`, "Room Nights", `Total Sales (${c})`],
    rows: d.labels.map((l, i) => [l, d.occupancy[i], d.arr[i], d.revpar[i], d.nights[i], d.sales[i]]), foot: ["Total", mean, "", "", d.nights.reduce((a, b) => a + b, 0), round2(d.sales.reduce((a, b) => a + b, 0))], numeric: [false, true, true, true, true, true] });
  type Row = { source: string; values: number[] };
  const wide = (title: string, values: number[]) => {
    const columns: Column<Row>[] = [{ label: "Source", value: (r) => r.source }, ...d.labels.map((label, i): Column<Row> => ({ label, value: (r) => r.values[i], numeric: true })), { label: "Total", value: (r) => round2(r.values.reduce((a, b) => a + b, 0)), numeric: true }];
    return <><h2 className="h2">{title}</h2><DataTable key={title + d.labels.length} title={title} size={5} rowKey={(r) => r.source} rows={[{ source: "PMS", values }]} columns={columns} /></>;
  };
  const chart = { labels: d.labels, unit };
  return (
    <>
      <AnalyticsHead title="Hotel Performance" range={range}><button type="button" className="btn red" onClick={report}>{range.mode} Report</button></AnalyticsHead>
      <div style={{ background: "#fff", padding: 10, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 430px), 1fr))", gap: "14px 40px" }}>
        <Chart {...chart} title="Closing occupancy" max={100} series={[{ name: "closing occupancy(%age)", colour: "#f4707e", values: d.occupancy }, { name: `Avg Sold: ${mean}`, colour: "#2f9d94", line: true, values: d.labels.map(() => mean) }]} />
        <Chart {...chart} title="ARR and RevPAR" series={[{ name: "ARR", colour: "#2f9d94", line: true, values: d.arr }, { name: "RevPAR", colour: "#e0a912", line: true, values: d.revpar }]} />
        <Chart {...chart} title="All Channels: Total Sales" series={[{ name: "Total Sales", colour: "#a98bfa", values: d.sales }]} />
        <Chart {...chart} title="All Channels: Total room nights" series={[{ name: "Total room nights", colour: "#f7cf6b", values: d.nights }]} />
        <Chart {...chart} title="Per Segment: Total Sales (By Segment)" series={d.segments.map((s, i) => ({ name: s.name, colour: SEGMENT[i % 3], values: s.sales }))} />
        <Chart {...chart} title="Per Segment: Total Room Nights (By Segment)" series={d.segments.map((s, i) => ({ name: s.name, colour: SEGMENT[i % 3], values: s.nights }))} />
      </div>
      {wide(`Sales (${c})`, d.sales)}{wide("Room Nights", d.nights)}
    </>
  );
}
