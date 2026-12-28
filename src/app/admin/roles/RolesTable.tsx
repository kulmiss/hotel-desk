"use client";
import { useState } from "react";
import { deleteRoleAction, saveRoleAction } from "@/actions/superadmin";
import { DataTable, link } from "@/components/DataTable";
import { PageHead } from "@/components/PageHead";
import { RoleDialog } from "@/components/RoleDialog";
import { useUI } from "@/components/ui";
import { MODULE_NAMES } from "@/lib/permissions";
import type { RoleRow } from "@/server/services/superadmin";

export function RolesTable({ roles }: { roles: RoleRow[] }) {
  const { say, form } = useUI(), [open, setOpen] = useState<Omit<RoleRow, "id" | "usernames"> & { id: string | null } | null>(null);
  const screens = (r: RoleRow) => Object.keys(r.permissions).length;
  const drop = (r: RoleRow) => (r.usernames ? say(`${r.name} is used by ${r.usernames} usernames. Give them another role first`)
    : form({ title: "Delete Role", note: `${r.name} is removed from every hotel.`, fields: [], values: {}, submit: () => deleteRoleAction({ id: r.id }) }));
  return (
    <>
      <PageHead title="Roles"><button type="button" className="btn" onClick={() => setOpen({ id: null, name: "", description: "", permissions: {} })}>Add Role</button></PageHead>
      <p className="note">Every hotel uses these roles. Hotels cannot add or change them.</p>
      <DataTable title="Roles" rows={roles} rowKey={(r) => r.id} columns={[
        { label: "Role", value: (r) => r.name, cell: link(setOpen) }, { label: "Details", value: (r) => r.description },
        { label: "Can open", value: screens, show: (r) => `${screens(r)} of ${MODULE_NAMES.length}`, numeric: true }, { label: "Usernames", value: (r) => r.usernames, numeric: true },
      ]} actions={(r) => [{ label: "Edit", icon: "edit", onClick: () => setOpen(r) }, { label: "Delete", icon: "trash", onClick: () => drop(r) }]} />
      {open && <RoleDialog role={open} onClose={() => setOpen(null)} save={({ id, name, description, permissions }) => saveRoleAction({ id, name, description, permissions: permissions as Record<string, string[]> })} />}
    </>
  );
}
