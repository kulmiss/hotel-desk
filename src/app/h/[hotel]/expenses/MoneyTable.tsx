"use client";
import { addDepositAction, addExpenseAction } from "@/actions/hotel";
import { DataTable, link } from "@/components/DataTable";
import { saveText } from "@/components/export";
import { useHotel } from "@/components/hotel/HotelProvider";
import { useUI } from "@/components/ui";
import { EXPENSE_CATEGORIES, PAYMENT_TYPES } from "@/config/app";
import { toCsv } from "@/lib/csv";
import { showDay, showTime } from "@/lib/dates";
import type { MoneyRow } from "@/server/services/payments";

const amount = { key: "amount", label: "Paid", kind: "number" } as const, type = { key: "type", label: "Type", kind: "select", options: PAYMENT_TYPES } as const, details = { key: "details", label: "Details" };

export function ExpenseButtons({ rows }: { rows: MoneyRow[] }) {
  const h = useHotel(), { form } = useUI(), slug = h.hotel.slug;
  const download = () => saveText(toCsv([["Date", "POS", "Guests", "Room No.", "Type", "Category", "Expense Date", "Invoice No.", "Receipt No.", "Details", "Comments", "Received", "Paid"],
    ...rows.map((r) => [showTime(r.at, h.hotel.timeZone), r.pos, r.guest, r.roomNo, r.type, r.category, r.expenseDate, r.invoiceNo, r.receiptNo, r.details, r.comments, r.received, r.paid])]), `expenses ${h.today()}.csv`);
  return (
    <>
      <button type="button" className="btn" onClick={download}>Download</button>
      {h.can("Expenses", "add") && <>
        <button type="button" className="btn" onClick={() => form({
          title: "Add Expenses", values: { category: EXPENSE_CATEGORIES[0], date: h.today(), type: "Cash", amount: "", invoiceNo: "", details: "" },
          fields: [{ key: "category", label: "Category", kind: "select", options: EXPENSE_CATEGORIES }, { key: "date", label: "Expense Date", kind: "date" }, type, amount, { key: "invoiceNo", label: "Invoice No." }, details],
          submit: (v, once) => addExpenseAction(slug, { ...v, once } as Parameters<typeof addExpenseAction>[1]),
        })}>Add Expenses</button>
        <button type="button" className="btn" onClick={() => form({
          title: "Deposit", note: "Money received that does not belong to a booking.", values: { name: "", date: h.today(), type: "Cash", amount: "", details: "" },
          fields: [{ key: "name", label: "Name" }, { key: "date", label: "Date", kind: "date" }, type, { ...amount, label: "Amount" }, details],
          submit: (v, once) => addDepositAction(slug, { ...v, once } as Parameters<typeof addDepositAction>[1]),
        })}>Deposit</button></>}
    </>
  );
}
export function MoneyTable({ rows }: { rows: MoneyRow[] }) {
  const h = useHotel(), c = h.hotel.currency, receipts = h.can("Payments") && (h.can("Reservation") || h.can("Reports"));
  return (
    <DataTable title="Expenses" size={20} rows={rows} rowKey={(r) => r.id} columns={[
      { label: "Date", value: (r) => r.at, show: (r) => showTime(r.at, h.hotel.timeZone) }, { label: "POS", value: (r) => r.pos, pick: true }, { label: "Guests", value: (r) => r.guest }, { label: "Room No.", value: (r) => r.roomNo, show: (r) => String(r.roomNo ?? "") },
      { label: "Type", value: (r) => r.type, pick: true }, { label: "Category", value: (r) => r.category, pick: true }, { label: "Expense Date", value: (r) => r.expenseDate, show: (r) => showDay(r.expenseDate) }, { label: "Invoice No.", value: (r) => r.invoiceNo },
      { label: "Receipt No.", value: (r) => r.receiptNo, show: (r) => String(r.receiptNo ?? ""), cell: (r, t) => (r.bookingId && receipts ? link<MoneyRow>((x) => h.openReceipt(x.bookingId!))(r, t) : t) },
      { label: "Details", value: (r) => r.details }, { label: "Comments", value: (r) => r.comments }, { label: `Received (${c})`, value: (r) => r.received, sum: true }, { label: `Paid (${c})`, value: (r) => r.paid, sum: true },
    ]} />
  );
}
