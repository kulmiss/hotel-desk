"use client";
import { resetPasswordAction, saveUserAction, setUserStatusAction } from "@/actions/superadmin";
import { chip, DataTable } from "@/components/DataTable";
import { PageHead } from "@/components/PageHead";
import { attempt, useUI } from "@/components/ui";
import type { UserRow } from "@/server/services/superadmin";

const first = (t: string) => t.trim().toLowerCase().split(/\s+/)[0].replace(/[^a-z0-9]/g, "");
type Option = { value: string; label: string };

export function UsersTable({ users, hotels, roles }: { users: UserRow[]; hotels: (Option & { slug: string })[]; roles: Option[] }) {
  const { say, form } = useUI();
  const dialog = (u: UserRow | null) => {
    if (!hotels.length) return say("Add a hotel first");
    let own = !!u;
    form({
      title: u ? "Edit Username" : "Add Username",
      fields: [{ key: "name", label: "Name" }, { key: "phone", label: "Phone", kind: "tel" }, { key: "hotelId", label: "Hotel", kind: "select", options: hotels }, { key: "roleId", label: "Role", kind: "select", options: roles },
        { key: "username", label: "Username" }, ...(u ? [] : [{ key: "password", label: "Password", kind: "password" as const, autoComplete: "new-password" }]), { key: "status", label: "Status", kind: "select", options: ["Active", "Disabled"] }],
      values: u ? { name: u.name, phone: u.phone, hotelId: u.hotelId, roleId: u.roleId, username: u.username, status: u.status }
        : { name: "", phone: "", hotelId: hotels[0].value, roleId: (roles.find((r) => r.label === "Reception") ?? roles[0]).value, username: "", password: "", status: "Active" },
      auto: (v, key) => {
        if (key === "username") own = true;
        if (own) return v;
        const hotel = hotels.find((h) => h.value === v.hotelId)!.slug.split("-")[0], name = first(String(v.name));
        return { ...v, username: name && `${name}.${hotel}` };
      },
      submit: (v) => saveUserAction({ ...v, id: u?.id ?? null } as Parameters<typeof saveUserAction>[0]),
    });
  };
  const reset = (u: UserRow) => form({
    title: "Reset Password", note: `${u.name}, ${u.username}. They are signed out everywhere.`, values: { password: "" },
    fields: [{ key: "password", label: "New Password", kind: "password", autoComplete: "new-password" }], submit: (v) => resetPasswordAction({ id: u.id, password: String(v.password) }),
  });
  const flip = async (u: UserRow) => {
    const r = await attempt(() => setUserStatusAction({ id: u.id, status: u.status === "Active" ? "Disabled" : "Active" }));
    say(r.ok ? r.message! : r.error);
  };
  return (
    <>
      <PageHead title="Usernames"><button type="button" className="btn" onClick={() => dialog(null)}>Add Username</button></PageHead>
      <DataTable title="Usernames" rows={users} rowKey={(u) => u.id} columns={[
        { label: "Name", value: (u) => u.name }, { label: "Username", value: (u) => u.username }, { label: "Hotel", value: (u) => u.hotel, pick: true },
        { label: "Role", value: (u) => u.role, pick: true }, { label: "Phone", value: (u) => u.phone }, { label: "Status", value: (u) => u.status, pick: true, cell: chip },
      ]} actions={(u) => [
        { label: "Edit", icon: "edit", onClick: () => dialog(u) }, { label: "Reset Password", icon: "key", onClick: () => reset(u) },
        { label: u.status === "Active" ? "Disable" : "Activate", icon: "power", onClick: () => flip(u) },
      ]} />
    </>
  );
}
