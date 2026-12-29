import { UserError } from "./result";

const FORMULA = /^[=+\-@\t\r]/;

/** Values that a spreadsheet would run as a formula get a leading quote. */
export function toCsv(rows: (string | number | null)[][]) {
  return rows.map((r) => r.map((v) => {
    let s = v == null ? "" : String(v);
    if (typeof v === "string" && FORMULA.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  }).join(",")).join("\r\n");
}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  // old Macs end a line with \r only
  const t = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n"), head = t.slice(0, t.indexOf("\n") >>> 0);
  // Excel uses ; or a tab in some countries
  const comma = head.includes(",") ? "," : head.includes(";") ? ";" : head.includes("\t") ? "\t" : ",";
  const endCell = () => { row.push(cell.trim().replace(/^'(?=[=+\-@])/, "")); cell = ""; };
  const endRow = () => { endCell(); if (row.some(Boolean)) rows.push(row); row = []; };
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (quoted) {
      if (c === '"' && t[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === comma) endCell();
    else if (c === "\n") endRow();
    else cell += c;
  }
  // otherwise the rest of the file would disappear into one cell
  if (quoted) throw new UserError('A " in the file is never closed');
  if (cell || row.length) endRow();
  return rows;
}

/** Turns CSV text into objects keyed by the lower-case header. */
export function csvRecords(text: string) {
  const [head, ...rows] = parseCsv(text);
  if (!head) return [];
  const keys = head.map((h) => h.toLowerCase());
  return rows.map((r) => Object.fromEntries(keys.map((k, i) => [k, r[i] ?? ""])) as Record<string, string>);
}
