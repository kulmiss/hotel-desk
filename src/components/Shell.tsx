"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { startTransition, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Icon } from "./Icon";
import { useUI } from "./ui";
import { changePasswordAction, signOutAction } from "@/actions/auth";
import { APP_NAME, APP_VERSION } from "@/config/app";
import { NO_SERVER, reachable } from "@/lib/online";

export type MenuGroup = { label: string; icon: string; items: { label: string; href: string; icon: string }[] };

export function Shell({ place, me, groups, visiting, children }: {
  place: { name: string; sub: string }; me: { username: string; role: string }; groups: MenuGroup[]; visiting?: boolean; children: ReactNode;
}) {
  const path = usePathname(), { say, form } = useUI();
  // "auto" is open on a computer and closed on a phone
  const [menu, setMenu] = useState<"auto" | "open" | "closed">("auto"), [user, setUser] = useState(false);
  const [closed, setClosed] = useState<string[]>(() => groups.slice(1).filter((g) => !g.items.some((i) => i.href === path)).map((g) => g.label));
  const phone = () => window.matchMedia("(max-width: 820px)").matches;
  useEffect(() => {
    if (!user) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setUser(false);
    const away = (e: PointerEvent) => !(e.target as Element).closest?.("[data-account]") && setUser(false);
    addEventListener("keydown", esc);
    addEventListener("pointerdown", away);
    return () => { removeEventListener("keydown", esc); removeEventListener("pointerdown", away); };
  }, [user]);
  // without internet the person must know that they are still signed in
  const signOut = async (e: FormEvent) => {
    e.preventDefault();
    if (await reachable()) startTransition(signOutAction); else say(`You are still signed in. ${NO_SERVER}`);
  };
  const changePassword = () => {
    setUser(false);
    form({
      title: "Change Password", values: { current: "", next: "", again: "" },
      fields: [{ key: "current", label: "Current Password", kind: "password", autoComplete: "current-password" }, { key: "next", label: "New Password", kind: "password", autoComplete: "new-password" }, { key: "again", label: "Confirm Password", kind: "password", autoComplete: "new-password" }],
      submit: (v) => (v.next !== v.again ? { ok: false, error: "The new passwords do not match" } : changePasswordAction({ current: String(v.current), next: String(v.next) })),
    });
  };
  const toggle = () => setMenu((m) => ((m === "auto" ? !phone() : m === "open") ? "closed" : "open"));

  return (
    <div className="shell" data-menu={menu}>
      <button type="button" className="scrim" aria-label="Close menu" onClick={() => setMenu("closed")} />
      <nav className="side" aria-label="Menu">
        <div style={{ height: 50, display: "flex", alignItems: "center", padding: "0 14px", background: "#1f2a2f", color: "#fff", fontSize: 18, fontWeight: 700 }}>{APP_NAME}</div>
        <div className="row" style={{ gap: 16, padding: "8px 18px 22px", background: "#f5f5f5", color: "#222", flexWrap: "nowrap", alignItems: "start", minHeight: 70 }}>
          <span aria-hidden="true" style={{ width: 38, height: 38, flex: "none", background: "#3f87ad", color: "#fff", display: "grid", placeItems: "center", fontSize: 19, fontWeight: 700 }}>{place.name[0]}</span>
          <span style={{ fontSize: 14, lineHeight: 1.25, paddingTop: 2 }}><strong style={{ fontWeight: 600 }}>{place.name}</strong><br /><span style={{ fontSize: 13, color: "#555" }}>{place.sub}</span></span>
        </div>
        {groups.map((g) => {
          const open = !closed.includes(g.label);
          return (
            <div key={g.label}>
              <button type="button" className="nav grp" aria-expanded={open} onClick={() => setClosed((c) => (open ? [...c, g.label] : c.filter((x) => x !== g.label)))}>
                <Icon name={g.icon} /><span style={{ flex: 1 }}>{g.label}</span><span aria-hidden="true">{open ? "⌄" : "‹"}</span>
              </button>
              {open && <div style={{ background: "#2c3b41", padding: "3px 0" }}>{g.items.map((i) => (
                <Link key={i.href} href={i.href} prefetch={false} className="nav" aria-current={path === i.href ? "page" : undefined} onClick={() => phone() && setMenu("closed")}><Icon name={i.icon} size={15} />{i.label}</Link>
              ))}</div>}
            </div>
          );
        })}
      </nav>
      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
        <header className="top" style={{ height: 50, display: "flex", alignItems: "center", padding: "0 12px", position: "relative" }}>
          <button type="button" className="tb" aria-label="Menu" onClick={toggle}><Icon name="menu" size={19} /></button>
          <span style={{ flex: 1 }} />
          <button type="button" className="tb" aria-label="Notifications" onClick={() => say("No new notifications")}><Icon name="bell" size={19} /></button>
          <button type="button" className="tb" data-account aria-label="Account" aria-expanded={user} onClick={() => setUser(!user)}>
            <span aria-hidden="true" style={{ width: 25, height: 25, borderRadius: "50%", background: "#fff", color: "#222", display: "grid", placeItems: "center", fontSize: 13, fontWeight: 700 }}>{place.name[0]}</span>
            <span className="uname">{place.name}</span>
          </button>
          {user && (
            <div data-account style={{ position: "absolute", right: 8, top: 50, zIndex: 12, width: 290, maxWidth: "calc(100vw - 16px)", background: "#fff", color: "#222", boxShadow: "0 4px 16px rgba(0,0,0,.35)" }}>
              <div style={{ padding: 18, textAlign: "center", background: "#14713c", color: "#fff" }}><strong style={{ fontSize: 18 }}>{place.name}</strong><div>Logged in as {me.username}</div><div>{me.role}</div></div>
              <div className="row between" style={{ padding: 10 }}>
                <button type="button" className="btn lite" onClick={changePassword}>Change Password</button>
                <form action={signOutAction} onSubmit={signOut}><button className="btn lite">Signout</button></form>
              </div>
            </div>
          )}
        </header>
        {visiting && (
          <div className="row between" style={{ padding: "6px 16px", background: "#fff3cd", color: "#4d3b00", fontSize: 14 }}>
            <span>You are viewing {place.name} as Superadmin</span><Link className="btn" href="/admin/hotels">← Back to Hotels</Link>
          </div>
        )}
        <main className="content">{children}</main>
        <footer className="row between" style={{ padding: "9px 16px", background: "#fff", borderTop: "1px solid #ddd", fontSize: 13 }}><span>{APP_NAME}</span><span><strong>Version</strong> {APP_VERSION}</span></footer>
      </div>
    </div>
  );
}
