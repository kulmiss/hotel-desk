"use client";
import { useRef } from "react";
import { useUI } from "@/components/ui";
import type { Result } from "@/lib/result";

export function UploadCsv({ send, columns }: { send: (csv: string) => Promise<Result>; columns: string }) {
  const { say, form } = useUI(), file = useRef<HTMLInputElement>(null);
  const read = async (f?: File) => {
    if (!f) return;
    if (f.size > 3_000_000) return say("The file is too large");
    if (!/\.csv$/i.test(f.name)) return say("Choose a .csv file. In Excel use Save As, CSV UTF-8");
    const csv = await f.text();
    form({ title: `Upload ${f.name}`, note: `The file needs these columns: ${columns}. If one row is wrong, nothing is saved.`, fields: [], values: {}, submitLabel: "Upload", submit: () => send(csv) });
  };
  return (
    <>
      <input ref={file} type="file" accept=".csv,text/csv" hidden aria-label="Upload file" onChange={(e) => { read(e.target.files?.[0]); e.target.value = ""; }} />
      <button type="button" className="btn" onClick={() => file.current?.click()}>Upload</button>
    </>
  );
}
