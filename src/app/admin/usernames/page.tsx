import type { Metadata } from "next";
import { requireSuperadmin } from "@/server/session";
import { listHotels, listRoles, listUsers } from "@/server/services/superadmin";
import { UsersTable } from "./UsersTable";

export const metadata: Metadata = { title: "Usernames" };

export default async function UsernamesPage() {
  await requireSuperadmin();
  const [users, hotels, roles] = await Promise.all([listUsers(), listHotels(), listRoles()]);
  return <UsersTable users={[...users]} hotels={hotels.map((h) => ({ value: h.id, label: h.name, slug: h.slug }))} roles={roles.map((r) => ({ value: r.id, label: r.name }))} />;
}
