import type { Metadata } from "next";
import { requireSuperadmin } from "@/server/session";
import { listSuperadminLogs } from "@/server/services/superadmin";
import { PageHead } from "@/components/PageHead";
import { FilterForm } from "@/components/ui";
import { DEFAULT_TIME_ZONE } from "@/config/app";
import { addDays, dayIn, isDay } from "@/lib/dates";
import { LogsTable } from "./LogsTable";

export const metadata: Metadata = { title: "Logs" };

export default async function LogsPage({ searchParams }: PageProps<"/admin/logs">) {
  await requireSuperadmin();
  const q = await searchParams, now = dayIn(DEFAULT_TIME_ZONE), from = isDay(q.from) ? q.from : addDays(now, -30), to = isDay(q.to) ? q.to : now;
  return (
    <>
      <PageHead title="Logs" />
      <FilterForm values={{ from, to }} fields={[{ key: "from", label: "From Date:", kind: "date" }, { key: "to", label: "To Date:", kind: "date" }]} />
      <LogsTable logs={[...(await listSuperadminLogs(from, to, DEFAULT_TIME_ZONE))]} />
    </>
  );
}
