"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { addHotelAction, editHotelAction, setHotelStatusAction } from "@/actions/superadmin";
import { chip, DataTable } from "@/components/DataTable";
import { PageHead } from "@/components/PageHead";
import { useUI, type FieldDef, type Values } from "@/components/ui";
import { CURRENCIES, DEFAULT_TIME_ZONE, TIME_ZONES } from "@/config/app";
import { dayIn, showDay } from "@/lib/dates";
import type { HotelRow } from "@/server/services/superadmin";

const slug = (t: string) => t.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const first = (t: string) => t.trim().toLowerCase().split(/\s+/)[0].replace(/[^a-z0-9]/g, "");
const zones = TIME_ZONES.map((z) => ({ value: z, label: z.split("/")[1].replaceAll("_", " ") }));
const place: FieldDef[] = [
  { key: "city", label: "City" }, { key: "phone", label: "Phone", kind: "tel" },
  { key: "currency", label: "Currency", kind: "select", options: CURRENCIES }, { key: "timeZone", label: "Time Zone", kind: "select", options: zones },
];
type AddHotel = Parameters<typeof addHotelAction>[0];
type EditHotel = Parameters<typeof editHotelAction>[0];

export function HotelsTable({ hotels }: { hotels: HotelRow[] }) {
  const { form } = useUI(), router = useRouter();
  const add = () => {
    const typed = new Set<string>();
    form({
      title: "Add Hotel", note: "The hotel starts empty, with one Hotel Admin username. Add more in Usernames.",
      fields: [{ key: "name", label: "Hotel Name" }, { key: "slug", label: "Hotel ID" }, ...place, { key: "admin", label: "Hotel Admin Name" }, { key: "username", label: "Username" }, { key: "password", label: "Password", kind: "password", autoComplete: "new-password" }],
      values: { name: "", slug: "", city: "", phone: "", currency: "ETB", timeZone: DEFAULT_TIME_ZONE, admin: "", username: "", password: "" },
      auto: (v, key) => {
        typed.add(key);
        const n: Values = { ...v };
        if (!typed.has("slug")) n.slug = slug(String(n.name));
        if (!typed.has("username")) n.username = first(String(n.admin)) ? `${first(String(n.admin))}.${String(n.slug).split("-")[0] || "hotel"}` : "";
        return n;
      },
      submit: (v) => addHotelAction(v as AddHotel),
    });
  };
  const edit = (h: HotelRow) => form({
    title: "Edit Hotel", note: "A new Currency changes the label only. It does not convert the amounts already saved.",
    fields: [{ key: "name", label: "Hotel Name" }, { key: "slug", label: "Hotel ID", disabled: true }, ...place],
    values: { name: h.name, slug: h.slug, city: h.city, phone: h.phone, currency: h.currency, timeZone: h.timeZone },
    submit: (v) => editHotelAction({ ...v, id: h.id } as EditHotel),
  });
  const flip = (h: HotelRow) => {
    const on = h.status === "Active";
    form({
      title: `${on ? "Suspend" : "Activate"} ${h.name}`, fields: [], values: {},
      note: on ? `Its ${h.usernames} usernames are signed out and cannot sign in until you activate it again. No data is deleted.` : "Its usernames can sign in again.",
      submit: () => setHotelStatusAction({ id: h.id, status: on ? "Suspended" : "Active" }),
    });
  };
  const occupancy = (h: HotelRow) => (h.rooms ? Math.round((h.occupied / h.rooms) * 100) : 0);
  return (
    <>
      <PageHead title="Hotels"><button type="button" className="btn" onClick={add}>Add Hotel</button></PageHead>
      <DataTable title="Hotels" rows={hotels} rowKey={(h) => h.id} columns={[
        { label: "Hotel", value: (h) => h.name, cell: (h, t) => <Link href={`/h/${h.slug}/dashboard`} prefetch={false} style={{ textDecoration: "none" }}>{t}</Link> },
        { label: "Hotel ID", value: (h) => h.slug }, { label: "City", value: (h) => h.city, pick: true }, { label: "Currency", value: (h) => h.currency, pick: true },
        { label: "Rooms", value: (h) => h.rooms, sum: true }, { label: "Occupancy (today)", value: occupancy, show: (h) => `${occupancy(h)} %`, numeric: true },
        { label: "Usernames", value: (h) => h.usernames, sum: true }, { label: "Added", value: (h) => h.createdAt, show: (h) => showDay(dayIn(DEFAULT_TIME_ZONE, h.createdAt)) },
        { label: "Status", value: (h) => h.status, pick: true, cell: chip },
      ]} actions={(h) => [
        { label: "Open", icon: "eye", onClick: () => router.push(`/h/${h.slug}/dashboard`) }, { label: "Edit", icon: "edit", onClick: () => edit(h) },
        { label: h.status === "Active" ? "Suspend" : "Activate", icon: "power", onClick: () => flip(h) },
      ]} />
    </>
  );
}
