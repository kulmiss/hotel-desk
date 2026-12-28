"use client";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { PageHead } from "@/components/PageHead";
import { FilterForm } from "@/components/ui";
import { showDay } from "@/lib/dates";
import type { FilterBy, Mode } from "@/lib/analytics";

export type RangeInfo = { mode: Mode; from: string; to: string; by: FilterBy; cut: boolean };

export function AnalyticsHead({ title, range: r, children }: { title: string; range: RangeInfo; children?: ReactNode }) {
  const router = useRouter(), path = usePathname();
  return (
    <>
      <PageHead title={<>Analytics <span className="mut" style={{ fontSize: 14 }}>&nbsp;{title}</span></>}><span style={{ fontSize: 13 }}>Analytics &gt; {title}</span></PageHead>
      <div className="row between"><div className="join">{(["Monthly", "Weekly", "Daily"] as const).map((m) => <button key={m} type="button" className={m === r.mode ? "btn on" : "btn"} aria-pressed={m === r.mode} onClick={() => router.push(`${path}?mode=${m}&to=${r.to}&by=${encodeURIComponent(r.by)}`)}>{m}</button>)}</div><div className="row">{children}</div></div>
      <FilterForm key={`${r.mode}${r.from}${r.to}${r.by}`} flat width={140} values={{ mode: r.mode, from: r.from, to: r.to, by: r.by }} fields={[
        { key: "mode", label: "Show:", kind: "select", options: ["Monthly", "Weekly", "Daily"] }, { key: "from", label: "From:", kind: "date" }, { key: "to", label: "To:", kind: "date" }, { key: "by", label: "Filter:", kind: "select", options: ["Checkout Date", "Checkin Date", "Booking Date"] },
      ]} />
      {r.cut && <p className="note">This is a long period for {r.mode}, so it starts on {showDay(r.from)}.</p>}
    </>
  );
}
