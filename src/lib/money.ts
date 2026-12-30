export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
// made once: making one for every amount is what takes the time in a long list
const short = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }), full = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const num = (n: number) => short.format(n);
export const money = (n: number, currency = "") =>
  `${currency ? currency + " " : ""}${full.format(n)}`;
export const sum = <T,>(rows: readonly T[], f: (row: T) => number) => round2(rows.reduce((a, r) => a + f(r), 0));
