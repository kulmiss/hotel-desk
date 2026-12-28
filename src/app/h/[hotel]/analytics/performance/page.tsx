import type { Metadata } from "next";
import { requireHotel } from "@/server/session";
import { analyticsFacts } from "@/server/services/reports";
import { performance } from "@/lib/analytics";
import { readRange } from "../range";
import { Performance } from "./Performance";

export const metadata: Metadata = { title: "Hotel Performance" };

export default async function PerformancePage({ params, searchParams }: PageProps<"/h/[hotel]/analytics/performance">) {
  const ctx = await requireHotel((await params).hotel, "Analytics"), range = readRange(ctx, await searchParams);
  return <Performance range={range} data={performance(await analyticsFacts(ctx, range), range)} />;
}
