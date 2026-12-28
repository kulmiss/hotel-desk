"use client";
import { APP_NAME } from "@/config/app";

export type Cell = string | number;
export type Sheet = { title: string; head: string[]; rows: Cell[][]; foot?: Cell[]; numeric: boolean[] };

function save(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
export const saveText = (text: string, name: string) => save(new Blob(["\uFEFF" + text], { type: "text/csv;charset=utf-8" }), name);
const fileName = (t: string) => t.replace(/[^\w -]+/g, "").trim() || APP_NAME;

export async function toExcel(s: Sheet) {
  const { default: write } = await import("write-excel-file/browser");
  const line = (r: Cell[], bold = false) => r.map((v) => (typeof v === "number"
    ? { value: v, type: Number, format: Number.isInteger(v) ? "#,##0" : "#,##0.00", ...(bold ? { fontWeight: "bold" as const } : {}) }
    : { value: v, type: String, ...(bold ? { fontWeight: "bold" as const } : {}) }));
  const data = [line(s.head, true), ...s.rows.map((r) => line(r)), ...(s.foot ? [line(s.foot, true)] : [])];
  await write(data, { columns: s.head.map((h, i) => ({ width: Math.min(40, Math.max(h.length, ...s.rows.slice(0, 200).map((r) => String(r[i] ?? "").length)) + 2) })) })
    .toFile(`${fileName(s.title)}.xlsx`);
}
const show = (v: Cell) => (typeof v === "number" ? v.toLocaleString("en-US", { maximumFractionDigits: 2 }) : v);

export async function toPdf(s: Sheet) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ orientation: s.head.length > 6 ? "landscape" : "portrait", format: s.head.length > 14 ? "a3" : "a4" });
  doc.setFontSize(14);
  doc.text(s.title, 10, 12);
  autoTable(doc, {
    startY: 17, margin: 10, head: [s.head], body: s.rows.map((r) => r.map(show)), foot: s.foot ? [s.foot.map(show)] : undefined, showFoot: "lastPage",
    styles: { fontSize: s.head.length > 12 ? 6 : 8, cellPadding: 1.5, overflow: "linebreak" }, headStyles: { fillColor: [58, 73, 80] }, footStyles: { fillColor: [240, 240, 240], textColor: 34 },
    columnStyles: Object.fromEntries(s.numeric.map((n, i) => [i, { halign: n ? ("right" as const) : ("left" as const) }])),
  });
  doc.save(`${fileName(s.title)}.pdf`);
}

/** Prints only this element, with the page's own styles. */
export function printElement(el: HTMLElement, title: string) {
  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;width:0;height:0;border:0";
  document.body.append(frame);
  const d = frame.contentDocument!;
  document.querySelectorAll('style, link[rel="stylesheet"]').forEach((n) => d.head.append(d.importNode(n, true)));
  const extra = d.createElement("style");
  extra.textContent = "body{background:#fff;padding:12px;-webkit-print-color-adjust:exact;print-color-adjust:exact}.noprint{display:none!important}";
  d.head.append(extra);
  d.title = title;
  d.body.append(d.importNode(el, true));
  // wait for the stylesheets of the new page
  setTimeout(() => {
    frame.contentWindow!.focus();
    frame.contentWindow!.print();
    setTimeout(() => frame.remove(), 60_000);
  }, 400);
}
export function printSheet(s: Sheet) {
  const box = document.createElement("div"), h = document.createElement("h1"), t = document.createElement("table");
  h.textContent = s.title;
  h.className = "h1";
  t.className = "dt-t";
  const add = (parent: HTMLElement, r: Cell[], tag: "td" | "th") => {
    const tr = document.createElement("tr");
    r.forEach((v, i) => { const c = document.createElement(tag); c.textContent = String(show(v)); c.style.cssText = `padding:5px 7px;height:auto;white-space:normal;text-align:${s.numeric[i] ? "right" : "left"}`; tr.append(c); });
    parent.append(tr);
  };
  add(t.createTHead(), s.head, "th");
  const body = t.createTBody();
  s.rows.forEach((r) => add(body, r, "td"));
  if (s.foot) add(t.createTFoot(), s.foot, "td");
  box.append(h, t);
  printElement(box, s.title);
}
