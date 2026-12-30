"use client";
import type { ReactNode } from "react";
import { removeDuplicatesAction, saveGuestAction, uploadGuestsAction } from "@/actions/hotel";
import { DataTable, link } from "@/components/DataTable";
import { saveText } from "@/components/export";
import { useHotel } from "@/components/hotel/HotelProvider";
import { UploadCsv } from "@/components/hotel/UploadCsv";
import { PageHead } from "@/components/PageHead";
import { useUI } from "@/components/ui";
import { ID_TYPES } from "@/config/app";
import { toCsv } from "@/lib/csv";
import type { GuestRow } from "@/lib/types";

export function GuestsTable({ guests, children }: { guests: GuestRow[]; children?: ReactNode }) {
  const h = useHotel(), { form } = useUI(), slug = h.hotel.slug, edit = h.can("Guests", "edit");
  const open = (g: GuestRow) => form({
    title: "Edit Guest", values: { name: g.name, phone: g.phone, email: g.email, idType: g.idType, idNumber: g.idNumber, country: g.country }, done: h.changed,
    fields: [{ key: "name", label: "Name" }, { key: "phone", label: "Phone", kind: "tel" }, { key: "email", label: "Email", kind: "email" }, { key: "idType", label: "Identity", kind: "select", options: ID_TYPES }, { key: "idNumber", label: "ID detail" }, { key: "country", label: "Country" }],
    submit: (v) => saveGuestAction(slug, { id: g.id, guest: Object.fromEntries(Object.entries(v).filter(([k, x]) => x !== g[k as keyof GuestRow])) as Parameters<typeof saveGuestAction>[1]["guest"] }),
  });
  const download = () => saveText(toCsv([["Name", "Phone", "Email", "Identity", "Photo ID", "Country", "City", "Address", "Total Value"], ...guests.map((g) => [g.name, g.phone, g.email, g.idType, g.idNumber, g.country, g.city, g.address, g.totalValue])]), `guests ${h.today()}.csv`);
  return (
    <>
      <PageHead title="Guests">
        {edit && <><button type="button" className="btn" onClick={() => form({
          title: "Remove Duplicates", fields: [], values: {}, submit: () => removeDuplicatesAction(slug, {}),
          note: "Guests with the same name and phone become one guest, with all their bookings. Guests with different ID numbers are never joined. This cannot be undone.",
        })}>Remove Duplicates</button><UploadCsv send={(csv) => uploadGuestsAction(slug, { csv })} columns="Name and Phone. It can also have Email, Identity, Photo ID, Country, City and Address" /></>}
        <button type="button" className="btn" onClick={download}>Download</button>
      </PageHead>
      {children}
      <DataTable title="Guests" rows={guests} rowKey={(g) => g.id} columns={[
        { label: "Photo ID", value: (g) => g.idNumber, cell: (g, t) => (g.hasPhoto ? <a href={`/h/${slug}/guests/${g.id}/photo`} target="_blank" rel="noreferrer">{t || "View"}</a> : t) },
        { label: "Name", value: (g) => g.name }, { label: "Phone", value: (g) => g.phone }, { label: "Email", value: (g) => g.email }, { label: `Total Value (${h.hotel.currency})`, value: (g) => g.totalValue, numeric: true },
        { label: "Previous Stays", value: (g) => g.stays, show: (g) => `View (${g.stays})`, cell: link(h.openStays) },
      ]} actions={(g) => [{ label: "Edit", icon: "edit", disabled: !edit, onClick: () => open(g) }]} />
    </>
  );
}
