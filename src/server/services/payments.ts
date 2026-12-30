import type { Tx } from "../db";
import { inHotel, type HotelContext } from "../tenant";
import { logHotel } from "../log";
import { startOf, today } from "./bookings";
import { addDays } from "@/lib/dates";
import { num } from "@/lib/money";
import { UserError } from "@/lib/result";
import type { Booking } from "@/lib/types";

export type PaymentInput = { type: string; amount: number; details: string; comments: string };

async function nextReceipt(tx: Tx) {
  const [{ receiptNo }] = await tx<{ receiptNo: number }[]>`update hotel_counters set receipt_no = receipt_no + 1 returning receipt_no`;
  return receiptNo;
}

/** For use inside a transaction that already locked the booking. */
export async function addPaymentIn(tx: Tx, ctx: HotelContext, b: Booking, i: PaymentInput) {
  if (["Cancelled", "No Show"].includes(b.status)) throw new UserError(`This booking is marked ${b.status}`);
  if (!(i.amount > 0)) throw new UserError("Enter an amount");
  if (i.amount > b.balance) throw new UserError("Amount is more than the balance");
  const receiptNo = await nextReceipt(tx);
  await tx`insert into payments ${tx({ ...i, hotelId: ctx.hotel.id, bookingId: b.id, payer: b.guestName, roomNo: b.roomNo, receiptNo, createdBy: ctx.user.username })}`;
  await logHotel(tx, ctx, "Payment", `${i.type} ${num(i.amount)}, receipt ${receiptNo}`, { booking: b });
  return receiptNo;
}

export const addPayment = (ctx: HotelContext, bookingId: string, i: PaymentInput) => inHotel(ctx, async (tx) => {
  await tx`select 1 from bookings where id = ${bookingId} for update`;
  const [b] = await tx<Booking[]>`select * from booking_rows where id = ${bookingId}`;
  if (!b) throw new UserError("This booking no longer exists");
  return addPaymentIn(tx, ctx, b, i);
});

/** Bookings that still have something to pay, for the $ button. */
export const unpaid = (ctx: HotelContext) => inHotel(ctx, (tx) => tx<{ id: string; guestName: string; roomNo: number | null; balance: number }[]>`
  select id, guest_name, room_no, balance from booking_rows
  where status in ('Checked in', 'Assigned', 'Checked out') and balance > 0
  order by array_position(array['Checked in', 'Checked out', 'Assigned'], status), room_no`);

const notLater = (ctx: HotelContext, day: string) => {
  if (day > today(ctx)) throw new UserError("The date cannot be after today");
};

export const addDeposit = (ctx: HotelContext, i: { name: string; date: string; type: string; amount: number; details: string }) => {
  notLater(ctx, i.date);
  return inHotel(ctx, async (tx) => {
    const receiptNo = await nextReceipt(tx);
    const at = i.date === today(ctx) ? tx`now()` : tx`${startOf(tx, ctx, i.date)} + interval '12 hours'`;
    await tx`insert into payments (hotel_id, payer, receipt_no, paid_at, type, amount, details, created_by)
      values (${ctx.hotel.id}, ${i.name.trim()}, ${receiptNo}, ${at}, ${i.type}, ${i.amount}, ${i.details.trim() || "Deposit"}, ${ctx.user.username})`;
    await logHotel(tx, ctx, "Deposit", `${i.type} ${num(i.amount)}, receipt ${receiptNo}`, { guestName: i.name.trim() });
  });
};

export const addExpense = (ctx: HotelContext, i: { category: string; date: string; type: string; amount: number; invoiceNo: string; details: string }) => {
  notLater(ctx, i.date);
  return inHotel(ctx, async (tx) => {
    const { date, ...rest } = i;
    await tx`insert into expenses ${tx({ ...rest, expenseDate: date, hotelId: ctx.hotel.id, createdBy: ctx.user.username })}`;
    await logHotel(tx, ctx, "Expense", `${i.category} ${num(i.amount)}, ${i.type}`);
  });
};

// the name is read from the guest, because it can be corrected after the payment
export type MoneyRow = {
  id: string; at: string; kind: "Payment" | "Expense"; pos: string; guest: string; roomNo: number | null; type: string; category: string;
  expenseDate: string | null; invoiceNo: string; receiptNo: number | null; bookingId: string | null; details: string; comments: string; received: number; paid: number;
};
export const listMoney = (ctx: HotelContext, i: { from: string; to: string; kind: string; type: string }) => inHotel(ctx, (tx) => tx<MoneyRow[]>`
  select * from (
    select p.id, paid_at as at, 'Payment' as kind, case when booking_id is null then 'Deposit' else 'Rooms' end as pos, coalesce(g.name, payer) as guest, room_no, type,
      '' as category, null::date as expense_date, '' as invoice_no, receipt_no, booking_id, details, comments, amount as received, 0::numeric as paid
    from payments p left join bookings b on b.id = p.booking_id left join guests g on g.id = b.guest_id where paid_at >= ${startOf(tx, ctx, i.from)} and paid_at < ${startOf(tx, ctx, addDays(i.to, 1))}
    union all
    select id, created_at, 'Expense', 'Expenses', '', null, type, category, expense_date, invoice_no, null, null, details, '', 0, amount
    from expenses where expense_date between ${i.from} and ${i.to}) m
  where (${i.kind} = 'All' or kind = ${i.kind}) and (${i.type} = 'All' or type = ${i.type})
  order by at desc`);
