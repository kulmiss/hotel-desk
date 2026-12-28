export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
export const num = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });
export const money = (n: number, currency = "") =>
  `${currency ? currency + " " : ""}${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const sum = <T,>(rows: readonly T[], f: (row: T) => number) => round2(rows.reduce((a, r) => a + f(r), 0));
