import type { Metadata } from "next";
import { requireSuperadmin } from "@/server/session";
import { listHotels } from "@/server/services/superadmin";
import { HotelsTable } from "./HotelsTable";

export const metadata: Metadata = { title: "Hotels" };

export default async function HotelsPage() {
  await requireSuperadmin();
  return <HotelsTable hotels={[...(await listHotels())]} />;
}
