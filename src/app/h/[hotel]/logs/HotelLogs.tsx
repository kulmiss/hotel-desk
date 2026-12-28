"use client";
import { DataTable } from "@/components/DataTable";
import { logColumns } from "@/components/hotel/columns";
import { useHotel } from "@/components/hotel/HotelProvider";
import type { LogRow } from "@/lib/types";

export const HotelLogs = ({ logs }: { logs: LogRow[] }) => <DataTable title="Logs" size={20} rows={logs} rowKey={(l) => l.id} columns={logColumns(useHotel())} />;
