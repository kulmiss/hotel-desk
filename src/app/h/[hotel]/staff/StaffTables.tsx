"use client";
import { useState } from "react";
import { chip, DataTable, link } from "@/components/DataTable";
import { PageHead } from "@/components/PageHead";
import { RoleDialog } from "@/components/RoleDialog";
import type { Permissions } from "@/lib/permissions";
import type { StaffRow } from "@/server/services/reports";

type Role = { id: string; name: string; description: string; permissions: Permissions; staff: number };

export function StaffTables({ staff, roles }: { staff: StaffRow[]; roles: Role[] }) {
  const [role, setRole] = useState<Role | null>(null);
  return (
    <>
      <PageHead title="Staff" />
      <p className="note">View only. To add, change or disable a person, contact the superadmin.</p>
      <DataTable title="Staff" rows={staff} rowKey={(u) => u.id} columns={[
        { label: "Name", value: (u) => u.name }, { label: "Username", value: (u) => u.username }, { label: "Phone", value: (u) => u.phone }, { label: "Role", value: (u) => u.role, pick: true }, { label: "Status", value: (u) => u.status, pick: true, cell: chip },
      ]} />
      <h2 className="h2">Roles</h2>
      <DataTable title="Roles" size={5} rows={roles} rowKey={(r) => r.id} columns={[
        { label: "Role", value: (r) => r.name, cell: link(setRole) }, { label: "Details", value: (r) => r.description }, { label: "Screens", value: (r) => Object.keys(r.permissions).length, numeric: true },
        { label: "Staff", value: (r) => r.staff, numeric: true }, { label: "Permissions", value: () => "View", cell: link(setRole) },
      ]} />
      {role && <RoleDialog role={role} onClose={() => setRole(null)} />}
    </>
  );
}
