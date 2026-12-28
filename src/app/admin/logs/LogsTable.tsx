"use client";
import { DataTable } from "@/components/DataTable";
import { DEFAULT_TIME_ZONE } from "@/config/app";
import { showTime } from "@/lib/dates";
import type { SuperadminLog } from "@/server/services/superadmin";

export const LogsTable = ({ logs }: { logs: SuperadminLog[] }) => (
  <DataTable title="Logs" size={20} rows={logs} rowKey={(l) => l.id} columns={[
    { label: "Date", value: (l) => l.at, show: (l) => showTime(l.at, DEFAULT_TIME_ZONE) }, { label: "Action Type", value: (l) => l.action, pick: true },
    { label: "Details", value: (l) => l.details }, { label: "Changed By", value: (l) => l.changedBy, pick: true },
  ]} />
);
