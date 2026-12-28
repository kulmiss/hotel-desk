"use client";
import { useState, type FormEvent } from "react";
import { attempt, Dialog, Fields, useSay } from "./ui";
import { ACTIONS, cleanPermissions, MODULE_NAMES, MODULES, type Action, type Module, type Permissions } from "@/lib/permissions";
import type { Result } from "@/lib/result";

type Role = { id: string | null; name: string; description: string; permissions: Permissions };

/** Without "save" the role can only be looked at. */
export function RoleDialog({ role, onClose, save }: { role: Role; onClose: () => void; save?: (r: Role) => Promise<Result> }) {
  const say = useSay(), [f, setF] = useState(role), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const flip = (m: Module, a: Action) => {
    const had = f.permissions[m] ?? [], on = had.includes(a);
    // no View means nothing else on that screen either
    const next = on ? (a === "view" ? [] : had.filter((x) => x !== a)) : [...had, a];
    setF({ ...f, permissions: cleanPermissions({ ...f.permissions, [m]: next }) });
    setError("");
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!save || busy) return;
    setBusy(true);
    const r = await attempt(() => save(f));
    setBusy(false);
    if (!r.ok) return setError(r.error);
    say(r.message ?? "Saved");
    onClose();
  };
  return (
    <Dialog label="Role" onClose={onClose} width={700}>
      <form className="stack" onSubmit={submit}>
        <div className="ph"><h2 className="h1">{save ? (role.id ? "Edit Role" : "Add Role") : role.name}</h2><button type="button" className="btn" onClick={onClose}>← Back</button></div>
        {save ? <Fields defs={[{ key: "name", label: "Role" }, { key: "description", label: "Details" }]} values={{ name: f.name, description: f.description }} set={(k, v) => { setF({ ...f, [k]: v }); setError(""); }} />
          : <p className="note">View only. Only the superadmin can change a role.</p>}
        <div style={{ overflowX: "auto" }}>
          <table className="perm">
            <thead><tr><th>Permissions</th>{ACTIONS.map(([a, label]) => <th key={a}>{label}</th>)}</tr></thead>
            <tbody>{MODULE_NAMES.map((m) => (
              <tr key={m}><td>{m}</td>{ACTIONS.map(([a, label]) => (
                <td key={a}>{(MODULES[m] as readonly Action[]).includes(a) && <input type="checkbox" aria-label={`${m}: ${label}`} checked={f.permissions[m]?.includes(a) ?? false} disabled={!save} onChange={() => flip(m, a)} />}</td>
              ))}</tr>
            ))}</tbody>
          </table>
        </div>
        {error && <p role="alert" className="err">{error}</p>}
        {save && <div className="row end"><button type="button" className="btn gray" onClick={onClose}>Cancel</button><button type="submit" className="btn" disabled={busy}>{busy ? "Saving..." : "Submit"}</button></div>}
      </form>
    </Dialog>
  );
}
