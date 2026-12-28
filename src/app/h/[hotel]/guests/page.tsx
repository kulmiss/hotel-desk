import type { Metadata } from "next";
import { requireHotel } from "@/server/session";
import { GUEST_LIMIT, listGuests } from "@/server/services/guests";
import { FilterForm } from "@/components/ui";
import { num } from "@/lib/money";
import { GuestsTable } from "./GuestsTable";

export const metadata: Metadata = { title: "Guests" };

export default async function GuestsPage({ params, searchParams }: PageProps<"/h/[hotel]/guests">) {
  const ctx = await requireHotel((await params).hotel, "Guests"), q = String((await searchParams).q ?? "").replaceAll("\0", "").slice(0, 80), guests = [...(await listGuests(ctx, q))];
  return (
    <GuestsTable guests={guests}>
      {(q || guests.length >= GUEST_LIMIT) && <>
        <p className="note">{guests.length >= GUEST_LIMIT ? `Showing the newest ${num(GUEST_LIMIT)} guests. Search here to find older ones.` : `Guests that match "${q}".`}</p>
        <FilterForm values={{ q }} fields={[{ key: "q", label: "Search Guest:", placeholder: "Name, phone, email or ID" }]} /></>}
    </GuestsTable>
  );
}
