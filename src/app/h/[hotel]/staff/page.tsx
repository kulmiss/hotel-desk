import type { Metadata } from "next";
import { requireHotel } from "@/server/session";
import { listStaff } from "@/server/services/reports";
import { StaffTables } from "./StaffTables";

export const metadata: Metadata = { title: "Staff" };

export default async function StaffPage({ params }: PageProps<"/h/[hotel]/staff">) {
  const { staff, roles } = await listStaff(await requireHotel((await params).hotel, "Staff"));
  return <StaffTables staff={[...staff]} roles={[...roles]} />;
}
