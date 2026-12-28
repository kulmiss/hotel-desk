import type { Metadata } from "next";
import { requireHotel } from "@/server/session";
import { RoomTypesTable } from "./RoomTypesTable";

export const metadata: Metadata = { title: "Room Types" };

export default async function RoomTypesPage({ params }: PageProps<"/h/[hotel]/room-types">) {
  await requireHotel((await params).hotel, "Room Types");
  return <RoomTypesTable />;
}
