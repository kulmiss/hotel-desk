"use client";
import { useRef } from "react";
import { useUI } from "@/components/ui";
import type { Result } from "@/lib/result";

/** Excel's plain "CSV" is not UTF-8, and "Unicode Text" is UTF-16. */
function decode(data: ArrayBuffer) {
  const [a, b] = new Uint8Array(data);
  if ((a === 0xff && b === 0xfe) || (a === 0xfe && b === 0xff)) return new TextDecoder(a === 0xff ? "utf-16le" : "utf-16be").decode(data);
  try { return new TextDecoder("utf-8", { fatal: true }).decode(data); } catch { return new TextDecoder("windows-1252").decode(data); }
}

export function UploadCsv({ send, columns }: { send: (csv: string, once?: string) => Promise<Result>; columns: string }) {
  const { say, form } = useUI(), file = useRef<HTMLInputElement>(null);
  const read = async (f?: File) => {
    if (!f) return;
    if (f.size > 3_000_000) return say("The file is too large");
    if (!/\.csv$/i.test(f.name)) return say("Choose a .csv file. In Excel use Save As, CSV UTF-8");
    const csv = decode(await f.arrayBuffer());
    form({ title: `Upload ${f.name}`, note: `The file needs these columns: ${columns}. If one row is wrong, nothing is saved.`, fields: [], values: {}, submitLabel: "Upload", submit: (_, once) => send(csv, once) });
  };
  return (
    <>
      <input ref={file} type="file" accept=".csv,text/csv" hidden aria-label="Upload file" onChange={(e) => { read(e.target.files?.[0]); e.target.value = ""; }} />
      <button type="button" className="btn" onClick={() => file.current?.click()}>Upload</button>
    </>
  );
}
