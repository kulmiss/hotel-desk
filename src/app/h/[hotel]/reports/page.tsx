import type { Metadata } from "next";
import { requireHotel } from "@/server/session";
import { today } from "@/server/services/bookings";
import { report, REPORT_KINDS, type ReportKind } from "@/server/services/reports";
import { PageHead } from "@/components/PageHead";
import { FilterForm } from "@/components/ui";
import { isDay } from "@/lib/dates";
import { ReportTable } from "./ReportTable";

export const metadata: Metadata = { title: "Reports" };
const STATUSES = ["All", "Assigned", "Checked in", "Checked out"];

export default async function ReportsPage({ params, searchParams }: PageProps<"/h/[hotel]/reports">) {
  const ctx = await requireHotel((await params).hotel, "Reports"), s = await searchParams, now = today(ctx);
  const kind = REPORT_KINDS.find((k) => k === s.kind) ?? ("Arrival Report" as ReportKind), from = isDay(s.from) ? s.from : now, to = isDay(s.to) ? s.to : now, status = STATUSES.includes(String(s.status)) ? String(s.status) : "All", q = String(s.q ?? "").slice(0, 80);
  const data = await report(ctx, { kind, from, to, status, q });
  return (
    <>
      <PageHead title="Reports" />
      <FilterForm flat values={{ kind, from, to, status, q }} fields={[
        { key: "kind", label: "Select Report", kind: "select", options: REPORT_KINDS }, { key: "from", label: "From Date:", kind: "date" }, { key: "to", label: "To Date:", kind: "date" },
        { key: "status", label: "Filter By:", kind: "select", options: STATUSES }, { key: "q", label: "Search Guest:", placeholder: "Enter Guest Name" },
      ]} />
      <h2 className="h2">{kind}</h2>
      <ReportTable key={kind} kind={kind} data={{ ...data, rows: [...data.rows] } as typeof data} />
    </>
  );
}
