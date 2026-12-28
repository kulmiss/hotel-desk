import type { Metadata } from "next";
import { requireHotel } from "@/server/session";
import { today } from "@/server/services/bookings";
import { listMoney } from "@/server/services/payments";
import { FilterForm } from "@/components/ui";
import { PageHead } from "@/components/PageHead";
import { PAYMENT_TYPES } from "@/config/app";
import { addDays, isDay } from "@/lib/dates";
import { ExpenseButtons, MoneyTable } from "./MoneyTable";

export const metadata: Metadata = { title: "Expenses" };

export default async function ExpensesPage({ params, searchParams }: PageProps<"/h/[hotel]/expenses">) {
  const ctx = await requireHotel((await params).hotel, "Expenses"), q = await searchParams, now = today(ctx), one = (v: unknown, list: readonly string[]) => (list.includes(String(v)) ? String(v) : "All");
  const from = isDay(q.from) ? q.from : addDays(now, -6), to = isDay(q.to) ? q.to : now, kind = one(q.kind, ["Payment", "Expense"]), type = one(q.type, PAYMENT_TYPES);
  const rows = [...(await listMoney(ctx, { from, to, kind, type }))];
  return (
    <>
      <PageHead title="Expenses" />
      <FilterForm flat values={{ from, to, kind, type }} fields={[
        { key: "from", label: "From Date:", kind: "date" }, { key: "to", label: "To Date:", kind: "date" }, { key: "kind", label: "Type:", kind: "select", options: ["All", "Payment", "Expense"] }, { key: "type", label: "Paid Type:", kind: "select", options: ["All", ...PAYMENT_TYPES] },
      ]}><ExpenseButtons rows={rows} /></FilterForm>
      <MoneyTable rows={rows} />
    </>
  );
}
