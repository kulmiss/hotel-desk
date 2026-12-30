"use client";
import { deleteRoomTypeAction, saveRoomTypeAction } from "@/actions/hotel";
import { DataTable } from "@/components/DataTable";
import { useHotel } from "@/components/hotel/HotelProvider";
import { PageHead } from "@/components/PageHead";
import { useUI } from "@/components/ui";
import { showRooms } from "@/lib/rooms";
import type { RoomType } from "@/lib/types";

export function RoomTypesTable() {
  const h = useHotel(), { form } = useUI(), slug = h.hotel.slug, c = h.hotel.currency, numbers = (t: RoomType) => showRooms(t.rooms.map((r) => r.number));
  const dialog = (t: RoomType | null) => form({
    title: t ? "Edit Room Type" : "Add Room Type", note: "Type a range like 101-110, or numbers with commas.",
    fields: [{ key: "name", label: "Room Type" }, { key: "rate", label: `Rate (${c})`, kind: "number" }, { key: "rooms", label: "Room No.", placeholder: "101-110, 201" }],
    values: t ? { name: t.name, rate: String(t.rate), rooms: numbers(t) } : { name: "", rate: "", rooms: "" },
    submit: (v) => saveRoomTypeAction(slug, { id: t?.id ?? null, name: String(v.name), rate: String(v.rate), rooms: String(v.rooms), ...(t ? { seen: { name: t.name, rate: t.rate, rooms: numbers(t) } } : {}) }),
  });
  return (
    <>
      <PageHead title="Room Types">{h.can("Room Types", "add") && <button type="button" className="btn" onClick={() => dialog(null)}>Add Room Type</button>}</PageHead>
      <DataTable title="Room Types" rows={h.types} rowKey={(t) => t.id} columns={[
        { label: "Room Type", value: (t) => t.name }, { label: `Rate (${c})`, value: (t) => t.rate, numeric: true }, { label: "Rooms", value: (t) => t.rooms.length, sum: true }, { label: "Room No.", value: numbers },
      ]} actions={(t) => [
        { label: "Edit", icon: "edit", disabled: !h.can("Room Types", "edit"), onClick: () => dialog(t) },
        { label: "Delete", icon: "trash", disabled: !h.can("Room Types", "del"), onClick: () => form({ title: `Delete ${t.name}`, note: `Its ${t.rooms.length} rooms are removed too.`, fields: [], values: {}, submitLabel: "Delete", submit: () => deleteRoomTypeAction(slug, { id: t.id }) }) },
      ]} />
    </>
  );
}
