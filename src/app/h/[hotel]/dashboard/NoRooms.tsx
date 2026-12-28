"use client";
import Link from "next/link";
import { useHotel } from "@/components/hotel/HotelProvider";

export function NoRooms() {
  const h = useHotel();
  return (
    <section className="card row between"><span>This hotel has no rooms yet. Add the Room Types first, then you can take reservations.</span>
      {h.can("Room Types", "add") && <Link className="btn" href={`/h/${h.hotel.slug}/room-types`}>Add Room Type</Link>}</section>
  );
}
