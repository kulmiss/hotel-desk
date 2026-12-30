import { phoneQuery } from "@/lib/phone";
import { describe, expect, it } from "vitest";
import { performance, periods, trends, type StayFact } from "@/lib/analytics";
import { csvRecords, parseCsv, toCsv } from "@/lib/csv";
import { addDays, dayIn, daysBetween, isDay, showDay, showTime } from "@/lib/dates";
import { round2 } from "@/lib/money";
import { countRooms } from "@/lib/occupancy";
import { cleanPermissions } from "@/lib/permissions";
import { parseRooms, showRooms } from "@/lib/rooms";
import { findDuplicates } from "@/server/services/guests";

describe("dates", () => {
  it("knows real days", () => {
    expect(isDay("2028-02-29")).toBe(true);
    for (const d of ["2027-02-29", "2027-13-01", "2027-1-1", "", null, "2027-01-01x"]) expect(isDay(d)).toBe(false);
  });
  it("counts over month and year ends", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(daysBetween("2028-02-28", "2028-03-01")).toBe(2);
  });
  it("uses the hotel's own day and time", () => {
    // 22:30 in London is already the next day in Addis Ababa
    expect(dayIn("Africa/Addis_Ababa", "2026-12-28T22:30:00Z")).toBe("2026-12-29");
    expect(showDay("2026-12-28")).toBe("28 Dec 26");
    expect(showTime("2026-12-28T12:44:00Z", "Africa/Addis_Ababa")).toBe("28 Dec 26 3:44 PM");
  });
});

it("rounds money to 2 decimals", () => {
  expect(round2(0.1 + 0.2)).toBe(0.3);
  expect(round2(1.005)).toBe(1.01);
});

describe("room numbers", () => {
  it("reads and writes ranges", () => {
    expect(parseRooms("201, 101-103,101")).toEqual([101, 102, 103, 201]);
    expect(parseRooms("101 - 103, 201 – 202")).toEqual([101, 102, 103, 201, 202]);
    expect(showRooms([201, 101, 103, 102, 301, 302])).toBe("101-103, 201, 301, 302");
  });
  it("refuses nonsense", () => {
    for (const t of ["", "abc", "103-101", "0", "1-900000", "101;102"]) expect(parseRooms(t)).toBeNull();
  });
});

describe("csv", () => {
  it("reads what Excel and old Macs write", () => {
    for (const t of ["Name,Phone\rAbel,1\r", "Name;Phone\r\nAbel;1", "Name\tPhone\nAbel\t1", "\uFEFFName,Phone\nAbel,1"]) expect(csvRecords(t)).toEqual([{ name: "Abel", phone: "1" }]);
    expect(csvRecords("Name,Phone\nA;B,1")).toEqual([{ name: "A;B", phone: "1" }]);
    expect(() => csvRecords('Name,Phone\n"Abel,1\nSara,2')).toThrow("never closed");
  });
  it("survives commas, quotes and new lines", () => {
    const rows = [["Name", "Note"], ['Abel "A", Jr', "two\nlines"]];
    expect(parseCsv(toCsv(rows))).toEqual(rows);
  });
  it("never writes a formula, and gives the same text back", () => {
    const text = toCsv([["Name"], ["=1+1"], ["+251900555201"]]);
    expect(text).toContain("'=1+1");
    expect(parseCsv(text)).toEqual([["Name"], ["=1+1"], ["+251900555201"]]);
  });
  it("reads columns by name, in any order, from Excel files", () => {
    expect(csvRecords("\uFEFFPhone,Name\r\n0900,Abel\r\n\r\n")).toEqual([{ phone: "0900", name: "Abel" }]);
  });
});

it("permissions: drops unknown ones and always adds View", () => {
  expect(cleanPermissions({ Reservation: ["add"], Dashboard: ["view", "del"], Hacking: ["view"], Logs: [] })).toEqual({ Reservation: ["view", "add"], Dashboard: ["view"] });
});

it("counts rooms: a late guest still has the room", () => {
  const b = { roomId: "a", status: "Checked in", checkIn: "2027-01-01", checkOut: "2027-01-03", complimentary: false, pax: 2 } as const;
  const count = (day: string, today: string) => countRooms(["a", "b"], [b], [], day, today);
  expect(count("2027-01-02", "2027-01-02")).toMatchObject({ occupied: 1, available: 1, guests: 2 });
  expect(count("2027-01-04", "2027-01-04")).toMatchObject({ occupied: 1, available: 1 });
  expect(count("2027-01-05", "2027-01-04")).toMatchObject({ occupied: 0, available: 2 });
});

it("counts rooms: a past day still shows the guest who left", () => {
  const b = { roomId: "a", status: "Checked out", checkIn: "2027-01-01", checkOut: "2027-01-03", complimentary: false, pax: 2 } as const;
  const count = (day: string) => countRooms(["a", "b"], [b], [], day, "2027-01-03");
  expect(count("2027-01-02")).toMatchObject({ occupied: 1, available: 1, guests: 2 });
  expect(count("2027-01-03")).toMatchObject({ occupied: 0, available: 2 });
});

describe("duplicates", () => {
  const g = (id: string, name: string, phone = "", idNumber = "") => ({ id, name, phone, idNumber });
  it("merges the same name and phone, whatever the phone format", () => {
    expect(findDuplicates([g("1", "Abel K", "0900555201"), g("2", "ABEL  k", "+251 900 555 201"), g("3", "Abel K")])).toEqual([{ keep: "1", drop: ["2", "3"] }]);
  });
  it("keeps different people apart", () => {
    expect(findDuplicates([g("1", "Abel K", "0900555201"), g("2", "Abel K", "0900555202"), g("3", "Abel K")])).toEqual([]);
    expect(findDuplicates([g("1", "Abel K", "0900555201", "A1"), g("2", "Abel K", "0900555201", "B2")])).toEqual([]);
  });
});

describe("analytics", () => {
  let room = 0;
  const stay = (more: Partial<StayFact>): StayFact => ({
    id: "1", roomId: String(++room), status: "Checked out", checkIn: "2027-01-30", checkOut: "2027-02-02", nights: 3, rate: 1000, segment: "Walk-in", mealPlan: "CP",
    paymentMode: "Pay at Hotel", bookedAt: "2027-01-28T09:00:00Z", complimentary: false, checkedInAt: null, ...more,
  });
  const r = { from: "2027-01-01", to: "2027-02-28", mode: "Monthly", by: "Checkout Date", timeZone: "UTC" } as const;
  it("splits a stay over the months it touches", () => {
    const rows = [stay({}), stay({ status: "Cancelled" })];
    const p = performance({ rooms: 2, stays: [rows[0]], bookings: rows }, r);
    expect(p.labels).toEqual(["Jan", "Feb"]);
    expect(p.occupancy).toEqual([round2(200 / 62), round2(100 / 56)]);
    expect(p.arr).toEqual([1000, 1000]);
    expect(p.sales).toEqual([0, 3000]);
  });
  it("leaves free rooms out of the average rate, not out of occupancy", () => {
    const p = performance({ rooms: 1, stays: [stay({ checkIn: "2027-01-01", checkOut: "2027-01-02" }), stay({ checkIn: "2027-01-03", checkOut: "2027-01-04", rate: 0, complimentary: true })], bookings: [] }, r);
    expect(p.arr[0]).toBe(1000);
    expect(p.occupancy[0]).toBe(round2(200 / 31));
  });
  it("weeks start on Monday", () => {
    expect(periods({ from: "2027-01-01", to: "2027-01-11", mode: "Weekly" }).map((p) => [p.key, p.days])).toEqual([["2026-12-28", 3], ["2027-01-04", 7], ["2027-01-11", 1]]);
  });
  it("shares and cancellations", () => {
    const t = trends({ rooms: 1, stays: [], bookings: [stay({}), stay({ status: "Cancelled" })] }, r, { mealPlans: ["CP", "EP"], paymentModes: ["Pay at Hotel"] });
    expect(t.lead.values[2]).toBe(100);
    expect(t.stay.values[2]).toBe(100);
    expect(t.meal.values).toEqual([100, 0]);
    expect(t.cancelled.values).toEqual([0, 50]);
  });
  it("the rates chart keeps the rates used most", () => {
    const bookings = [...Array.from({ length: 20 }, (_, i) => stay({ rate: 100 + i })), stay({ rate: 5000 }), stay({ rate: 5000 })];
    const { rates } = trends({ rooms: 1, stays: [], bookings }, r, { mealPlans: ["CP"], paymentModes: ["Pay at Hotel"] });
    expect(rates.labels).toHaveLength(15);
    expect(rates.labels.at(-1)).toBe("5000");
  });
  it("shows zeros, not errors, for an empty hotel", () => {
    expect(performance({ rooms: 0, stays: [], bookings: [] }, r).occupancy).toEqual([0, 0]);
  });
});

it("a phone is found however it is written", () => {
  const finds = (saved: string, typed: string) => !!phoneQuery(typed) && phoneQuery(saved).includes(phoneQuery(typed));
  for (const typed of ["0911223344", "+251 911 22 33 44", "911223", "223344"]) expect(finds("+251 911 22 33 44", typed)).toBe(true);
  expect(finds("0911 22 33 44", "+251911223344")).toBe(true);
  for (const typed of ["0911223345", "251", "Room 0911", "2026-12-28 x", ""]) expect(finds("+251 911 22 33 44", typed)).toBe(false);
});
