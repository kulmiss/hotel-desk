"use client";
import { useMemo, useState, type ReactNode } from "react";
import { Icon } from "./Icon";
import { useSay } from "./ui";
import { printSheet, toExcel, toPdf, type Cell, type Sheet } from "./export";
import { num, round2 } from "@/lib/money";
import { phoneQuery } from "@/lib/phone";

export type RowAction = { label: string; icon: string; disabled?: boolean; onClick: () => void };
export type Column<R> = {
  label: string;
  /** The value used to sort, search, filter and export. Empty means blank. */
  value: (row: R) => Cell | null | undefined;
  /** How the value reads on the screen and in exports, if not as it is. */
  show?: (row: R) => string;
  /** Extra markup around the text, like a link. */
  cell?: (row: R, text: string) => ReactNode;
  sum?: boolean; pick?: boolean; numeric?: boolean;
};
type Sort = { col: number; dir: 1 | -1 } | null;

const CHIPS: Record<string, [string, string]> = { Active: ["#d5efdc", "#12502a"], Suspended: ["#f6d5d5", "#8a1515"], Disabled: ["#f6d5d5", "#8a1515"] };
export const chip = (_: unknown, text: string) => {
  const c = CHIPS[text];
  return c ? <span className="chip" style={{ background: c[0], color: c[1] }}>{text}</span> : text;
};
export const link = <R,>(go: (row: R) => void) => function LinkCell(row: R, text: string) {
  return text ? <button type="button" className="dt-l" onClick={() => go(row)}>{text}</button> : "";
};

function text<R>(c: Column<R>, r: R) {
  if (c.show) return c.show(r);
  const v = c.value(r);
  return v == null ? "" : typeof v === "number" ? num(v) : v;
}

/** What a search looks through. Dates and amounts are slow to write out, so a cell is written when it is first needed and not again for every letter. */
type Words = { shown: string; number: string };
const written = new WeakMap<object, WeakMap<object, Words[]>>();
function wordsOf<R>(columns: Column<R>[], r: R) {
  let rows = written.get(columns);
  if (!rows) written.set(columns, (rows = new WeakMap()));
  let cells = rows.get(r as object);
  if (!cells) rows.set(r as object, (cells = []));
  const row = cells;
  return (i: number) => {
    if (row[i]) return row[i];
    const v = columns[i].value(r);
    return (row[i] = { shown: text(columns[i], r), number: typeof v === "number" ? String(v) : "" });
  };
}
/** 3,800 is also found by typing 3800, and a phone however its digits are written. */
const finder = (typed: string) => {
  const words = typed.trim().toLowerCase(), phone = phoneQuery(words);
  return ({ shown, number }: Words) => shown.toLowerCase().includes(words) || (number ? number.includes(words) : !!phone && phoneQuery(shown).includes(phone));
};
/** One table cell for the clipboard. A spreadsheet must not run it as a formula or split it. */
const plain = (v: Cell) => (typeof v === "number" ? v : v.replace(/\s+/g, " ").replace(/^(?=[=@])/, "'"));

export function DataTable<R>({ title, columns, rows, rowKey, actions, size: firstSize = 10, sort: firstSort = null }: {
  title: string; columns: Column<R>[]; rows: readonly R[]; rowKey: (row: R) => string | number; actions?: (row: R) => RowAction[]; size?: number; sort?: Sort;
}) {
  const say = useSay();
  const [q, setQ] = useState(""), [sort, setSort] = useState<Sort>(firstSort), [page, setPage] = useState(0), [size, setSize] = useState(firstSize);
  const [hidden, setHidden] = useState<number[]>([]), [filters, setFilters] = useState<Record<number, string>>({}), [open, setOpen] = useState<"" | "columns" | "filter">("");
  const isNumber = (c: Column<R>) => !!(c.numeric || c.sum);

  const found = useMemo(() => {
    const hit = finder(q), active = Object.entries(filters).filter(([, v]) => v).map(([i, v]) => ({ i: +i, v, hit: finder(v) }));
    const list = !q.trim() && !active.length ? [...rows] : rows.filter((r) => {
      const cell = wordsOf(columns, r);
      return (!q.trim() || columns.some((_, i) => hit(cell(i)))) && active.every((f) => (columns[f.i].pick ? cell(f.i).shown === f.v : f.hit(cell(f.i))));
    });
    const c = sort && columns[sort.col];
    if (!c) return list;
    return [...list].sort((a, b) => {
      const x = c.value(a) ?? "", y = c.value(b) ?? "";
      return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "en", { numeric: true })) * sort.dir;
    });
  }, [rows, columns, q, filters, sort]);

  const pages = Math.max(1, Math.ceil(found.length / size)), at = Math.min(page, pages - 1), from = at * size;
  const live = columns.map((c, i) => ({ c, i })).filter((x) => !hidden.includes(x.i)), hasFoot = found.length > 0 && columns.some((c) => c.sum);
  const total = (c: Column<R>) => round2(found.reduce((a, r) => a + (Number(c.value(r)) || 0), 0));
  const sheet = (): Sheet => ({
    title, head: live.map((x) => x.c.label), numeric: live.map((x) => isNumber(x.c)),
    rows: found.map((r) => live.map(({ c }) => { const v = c.value(r); return typeof v === "number" && !c.show ? v : text(c, r); })),
    foot: hasFoot ? live.map(({ c }, i) => (c.sum ? total(c) : i === 0 ? "Total :" : "")) : undefined,
  });
  const copy = async () => {
    const s = sheet();
    try {
      await navigator.clipboard.writeText([s.head, ...s.rows].map((r) => r.map(plain).join("\t")).join("\n"));
      say(`Copied ${s.rows.length} rows`);
    } catch { say("This browser did not allow Copy"); }
  };
  const file = (make: (s: Sheet) => Promise<void> | void) => async () => { try { await make(sheet()); } catch { say("The file could not be made. Try again"); } };
  const first = Math.max(0, Math.min(at - 1, pages - 3)), near = Array.from({ length: Math.min(3, pages) }, (_, i) => first + i);
  const jump = (label: string, aria: string, to: number, off: boolean) => <button type="button" className="dt-b pg" aria-label={aria} disabled={off} onClick={() => setPage(to)}>{label}</button>;

  return (
    <div className="dt">
      <div className="dt-bar">
        <div className="dt-g">
          <button type="button" className="dt-b" onClick={copy}>Copy</button>
          <button type="button" className="dt-b" onClick={file(toExcel)}>Excel</button>
          <button type="button" className="dt-b" onClick={file(toPdf)}>PDF</button>
          <button type="button" className="dt-b" onClick={file(printSheet)}>Print</button>
          <button type="button" className="dt-b" aria-pressed={open === "columns"} onClick={() => setOpen(open === "columns" ? "" : "columns")}>Columns</button>
          <button type="button" className="dt-b" aria-pressed={open === "filter"} onClick={() => { setOpen(open === "filter" ? "" : "filter"); setFilters({}); }}>Filter</button>
        </div>
        <label className="dt-g" style={{ fontSize: 14 }}>Search: <input className="dt-i" type="search" value={q} style={{ width: 190 }} onChange={(e) => { setQ(e.target.value); setPage(0); }} /></label>
      </div>
      {open === "columns" && (
        <div className="dt-g" style={{ gap: "8px 18px", padding: "10px 14px", background: "#f6f6f7", borderTop: "1px solid #e4e5e8" }}>
          {columns.map((c, i) => <label key={i} className="check"><input type="checkbox" checked={!hidden.includes(i)} onChange={() => setHidden((h) => (h.includes(i) ? h.filter((x) => x !== i) : [...h, i]))} />{c.label}</label>)}
        </div>
      )}
      {open === "filter" && (
        <div className="fields" style={{ ["--w" as string]: "150px", padding: "12px 14px", background: "#f6f6f7", borderTop: "1px solid #e4e5e8" }}>
          {columns.map((c, i) => (
            <label key={i} className="fl">{c.label}
              {c.pick ? (
                <select className="dt-i" value={filters[i] ?? ""} onChange={(e) => { setFilters({ ...filters, [i]: e.target.value }); setPage(0); }}>
                  <option value="">All</option>
                  {[...new Set([filters[i] ?? "", ...rows.map((r) => text(c, r))])].filter(Boolean).sort().map((v) => <option key={v}>{v}</option>)}
                </select>
              ) : <input className="dt-i" value={filters[i] ?? ""} onChange={(e) => { setFilters({ ...filters, [i]: e.target.value }); setPage(0); }} />}
            </label>
          ))}
        </div>
      )}
      <div className="dt-w">
        <table className="dt-t" aria-label={title}>
          <thead><tr>
            {live.map(({ c, i }) => {
              const on = sort?.col === i;
              return (
                <th key={i} scope="col" aria-sort={on ? (sort.dir > 0 ? "ascending" : "descending") : "none"}>
                  <button type="button" className="dt-h" onClick={() => setSort({ col: i, dir: on && sort.dir > 0 ? -1 : 1 })}>
                    <span>{c.label}</span><span aria-hidden="true" style={{ fontSize: 12, opacity: on ? 1 : 0.6 }}>{on ? (sort.dir > 0 ? "↑" : "↓") : "↓↑"}</span>
                  </button>
                </th>
              );
            })}
            {actions && <th scope="col"><span className="dt-h">Action</span></th>}
          </tr></thead>
          <tbody>
            {found.slice(from, from + size).map((r) => (
              <tr key={rowKey(r)}>
                {live.map(({ c, i }) => <td key={i} style={{ textAlign: isNumber(c) ? "right" : "left" }}>{c.cell ? c.cell(r, text(c, r)) : text(c, r)}</td>)}
                {actions && <td><span style={{ display: "inline-flex", gap: 2 }}>{actions(r).map((a) => (
                  <button key={a.label} type="button" className="dt-a" aria-label={a.label} title={a.label} disabled={a.disabled} onClick={a.onClick}><Icon name={a.icon} size={19} /></button>
                ))}</span></td>}
              </tr>
            ))}
          </tbody>
          {hasFoot && <tfoot><tr>{live.map(({ c, i }, n) => <td key={i} style={{ textAlign: isNumber(c) ? "right" : "left" }}>{c.sum ? num(total(c)) : n === 0 ? "Total :" : ""}</td>)}{actions && <td />}</tr></tfoot>}
        </table>
      </div>
      {!found.length && <p style={{ margin: 0, padding: "26px 14px", textAlign: "center", color: "#5a636d", fontSize: 16 }}>No Data</p>}
      <div className="dt-bar" style={{ fontSize: 15, borderTop: "1px solid #e4e5e8" }}>
        <label className="dt-g">Items per page: <select className="dt-i" value={size} onChange={(e) => { setSize(+e.target.value); setPage(0); }}>{[5, 10, 20, 50, 100].map((n) => <option key={n}>{n}</option>)}</select></label>
        <div className="dt-g">
          <span style={{ marginRight: 6 }} aria-live="polite">{found.length ? from + 1 : 0} – {Math.min(found.length, from + size)} of {num(found.length)}</span>
          {jump("«", "First page", 0, at === 0)}{jump("‹", "Previous page", at - 1, at === 0)}
          {near.map((i) => <button key={i} type="button" className="dt-b pg" aria-label={`Page ${i + 1}`} aria-pressed={i === at} onClick={() => setPage(i)}>{i + 1}</button>)}
          {jump("›", "Next page", at + 1, at >= pages - 1)}{jump("»", "Last page", pages - 1, at >= pages - 1)}
        </div>
      </div>
    </div>
  );
}
