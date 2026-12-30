"use client";
import { startTransition, useActionState, useState, type FormEvent } from "react";
import { signInAction } from "@/actions/auth";
import { NO_SERVER, reachable } from "@/lib/online";

export function LoginForm() {
  const [state, action, sending] = useActionState(signInAction, { error: "" }), [username, setUsername] = useState(""), [away, setAway] = useState(false), [asking, setAsking] = useState(false);
  const busy = sending || asking;
  // with "action" alone, a wrong password would also untick Remember Me
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const typed = new FormData(e.currentTarget);
    // more clicks while the internet is slow would each count as a wrong password
    setAsking(true);
    const there = await reachable();
    setAsking(false);
    setAway(!there);
    if (there) startTransition(() => action(typed));
  };
  return (
    <form className="card stack" action={action} onSubmit={submit} style={{ padding: 20 }}>
      <p style={{ margin: 0, textAlign: "center" }}>Sign in to start your session</p>
      <label className="fl">Username<input className="in" name="username" autoComplete="username" autoCapitalize="none" required value={username} onChange={(e) => setUsername(e.target.value)} /></label>
      <label className="fl">Password<input className="in" name="password" type="password" autoComplete="current-password" required /></label>
      {(away || state.error) && <p role="alert" className="err">{away ? NO_SERVER : state.error}</p>}
      <div className="row between">
        <label className="row"><input type="checkbox" name="remember" style={{ width: 17, height: 17 }} />Remember Me</label>
        <button className="btn" type="submit" disabled={busy}>{busy ? "Signing in..." : "Sign In"}</button>
      </div>
    </form>
  );
}
