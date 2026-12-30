import { z } from "zod";
import { EXPENSE_CATEGORIES, GENDERS, ID_TYPES, MEAL_PLANS, PAYMENT_MODES, PAYMENT_TYPES, SEGMENTS, SERVICES } from "@/config/app";
import { addDays, dayIn, isDay } from "@/lib/dates";
import { round2 } from "@/lib/money";

// the words people see for every rule below that has no message of its own
z.config({ customError: (i) => (i.code === "too_big" ? "This text is too long" : i.code === "invalid_type" || i.code === "invalid_union" || i.code === "invalid_value" ? "Something in the form is missing or not valid" : undefined) });

export const id = z.uuid("Choose from the list");
export const text = z.string().max(500, "This text is too long");
export const day = (label = "Date") => z.string().refine(isDay, `${label} is not a valid date`);
const enter = (label: string) => `Enter ${/^[aeiou]/i.test(label) ? "an" : "a"} ${label.toLowerCase()}`;
/** An empty field is a mistake. Without this it would count as 0. */
const filled = (v: unknown) => (v == null || (typeof v === "string" && !v.trim()) ? NaN : v);
export const amount = (label = "Amount") => z.preprocess(filled, z.coerce.number(enter(label)).max(1e10, `${label} is too large`)).transform(round2);
export const positive = (label = "Amount") => amount(label).refine((n) => n > 0, enter(label));
const count = (label: string, max: number) => z.coerce.number(`Enter ${label}`).int(`${label} must be a whole number`).min(1, `Enter ${label}`).max(max, `${label} can be at most ${max}`);

const optionalDay = z.union([z.literal("").transform(() => null), z.null(), day("Date of Birth").refine((d) => d <= addDays(dayIn("UTC"), 1), "Date of Birth is in the future")]);
export const guest = z.object({
  name: z.string().max(120, "Name is too long"), phone: z.string().max(40, "Phone is too long"),
  email: z.union([z.literal(""), z.email("Email is not valid")]), dateOfBirth: optionalDay, gender: z.enum(GENDERS), vip: z.boolean(),
  country: text, state: text, city: text, zip: text, address: text, idType: z.enum(ID_TYPES, `Identity must be ${ID_TYPES.filter(Boolean).join(", ")} or empty`), idNumber: z.string().max(80, "ID detail is too long"),
});
/** Made by the window, so the same window sent twice is saved once. */
export const once = z.uuid().optional();
export const booking = z.object({
  checkIn: day("Check-In Date"), checkOut: day("Check-Out Date"), roomTypeId: id,
  roomId: z.union([z.literal("").transform(() => null), z.null(), id]),
  rate: amount("Rate").refine((n) => n >= 0, "Rate cannot be less than 0"), pax: count("#Guest", 20),
  mealPlan: z.enum(MEAL_PLANS), segment: z.enum(SEGMENTS), paymentMode: z.enum(PAYMENT_MODES),
  billTo: text, specialRequest: z.string().max(2000, "Special Request is too long"), complimentary: z.boolean(), guest,
  extraGuests: z.array(z.object({ name: z.string().max(120), idNumber: z.string().max(80) })).max(20, "Too many additional guests"),
});
export const seen = booking.pick({ checkIn: true, checkOut: true, roomTypeId: true, roomId: true, rate: true });
export const was = booking.pick({ pax: true, mealPlan: true, segment: true, paymentMode: true, billTo: true, specialRequest: true, guest: true, extraGuests: true });
export const payment = z.object({ type: z.enum(PAYMENT_TYPES), amount: positive(), details: text, comments: text, once });
export const many = z.object({
  kind: z.enum(["Multi Booking", "Groups"]), name: z.string().max(120), phone: z.string().max(40), roomTypeId: id,
  rooms: count("#Rooms", 200), checkIn: day("Check-In Date"), checkOut: day("Check-Out Date"), once,
});
export const service = z.object({ name: z.enum(SERVICES), qty: count("Qty", 1000), amount: positive(), once });
export const expense = z.object({ category: z.enum(EXPENSE_CATEGORIES), date: day("Expense Date"), type: z.enum(PAYMENT_TYPES), amount: positive(), invoiceNo: text, details: text, once });
export const deposit = z.object({ name: z.string().trim().min(1, "Name is required").max(120), date: day(), type: z.enum(PAYMENT_TYPES), amount: positive(), details: text, once });
