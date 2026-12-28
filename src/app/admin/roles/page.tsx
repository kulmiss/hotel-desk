import type { Metadata } from "next";
import { requireSuperadmin } from "@/server/session";
import { listRoles } from "@/server/services/superadmin";
import { RolesTable } from "./RolesTable";

export const metadata: Metadata = { title: "Roles" };

export default async function RolesPage() {
  await requireSuperadmin();
  return <RolesTable roles={[...(await listRoles())]} />;
}
