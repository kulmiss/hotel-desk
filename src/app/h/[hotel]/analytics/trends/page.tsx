import type { Metadata } from "next";
import { requireHotel } from "@/server/session";
import { analyticsFacts } from "@/server/services/reports";
import { Chart } from "@/components/Chart";
import { MEAL_PLANS, PAYMENT_MODES } from "@/config/app";
import { trends } from "@/lib/analytics";
import { AnalyticsHead } from "../AnalyticsHead";
import { readRange } from "../range";

export const metadata: Metadata = { title: "Trend Analysis" };

export default async function TrendsPage({ params, searchParams }: PageProps<"/h/[hotel]/analytics/trends">) {
  const ctx = await requireHotel((await params).hotel, "Analytics"), range = readRange(ctx, await searchParams), t = trends(await analyticsFacts(ctx, range), range, { mealPlans: MEAL_PLANS, paymentModes: PAYMENT_MODES });
  const one = (title: string, d: { labels: string[]; values: number[] }, unit: string, name = "%age of bookings") => <Chart title={title} labels={d.labels} unit={unit} series={[{ name, colour: "#8fcdf2", values: d.values }]} />;
  return (
    <>
      <AnalyticsHead title="Trend Analysis" range={range} />
      <div style={{ background: "#fff", padding: 10, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 430px), 1fr))", gap: "14px 40px" }}>
        {one("Lead time (days)", t.lead, "days")}{one("Length of Stay (nights)", t.stay, "nights")}
        <Chart title="Occupancy by day of week" labels={t.weekday.labels} unit="day" series={[{ name: "Occupancy %", colour: "#62cfc6", values: t.weekday.occupancy }, { name: "Bookings %", colour: "#8fcdf2", values: t.weekday.bookings }]} />
        {one("Last minute bookings (hour of the day)", t.lastMinute, "hour", "%age of same-day bookings")}{one("Cancellation Percentages", t.cancelled, "month", "%age of cancelled bookings")}
        {one(`Rates (${ctx.hotel.currency})`, t.rates, "rate")}{one("Meal Plan (overall)", t.meal, "plan", "% of Meal Plan")}{one("Payment Mode (overall)", t.mode, "mode", "% of Payment")}
      </div>
    </>
  );
}
