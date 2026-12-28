import { requireSuperadmin } from "@/server/session";
import { Shell } from "@/components/Shell";

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const u = await requireSuperadmin();
  return (
    <Shell place={{ name: "Superadmin", sub: "All hotels" }} me={{ username: u.username, role: u.role }} groups={[{
      label: "Superadmin", icon: "pms", items: [
        { label: "Hotels", href: "/admin/hotels", icon: "pms" }, { label: "Roles", href: "/admin/roles", icon: "key" },
        { label: "Usernames", href: "/admin/usernames", icon: "people" }, { label: "Logs", href: "/admin/logs", icon: "doc" }],
    }]}>{children}</Shell>
  );
}
