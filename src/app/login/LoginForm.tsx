"use client";
import { useActionState, useState } from "react";
import { signInAction } from "@/actions/auth";

export function LoginForm() {
  const [state, action, busy] = useActionState(signInAction, { error: "" }), [username, setUsername] = useState(""), [remember, setRemember] = useState(false);
  return (
    <form className="card stack" action={action} style={{ padding: 20 }}>
      <p style={{ margin: 0, textAlign: "center" }}>Sign in to start your session</p>
      <label className="fl">Username<input className="in" name="username" autoComplete="username" autoCapitalize="none" required value={username} onChange={(e) => setUsername(e.target.value)} /></label>
      <label className="fl">Password<input className="in" name="password" type="password" autoComplete="current-password" required /></label>
      {state.error && <p role="alert" className="err">{state.error}</p>}
      <div className="row between">
        <label className="row"><input type="checkbox" name="remember" checked={remember} onChange={(e) => setRemember(e.target.checked)} style={{ width: 17, height: 17 }} />Remember Me</label>
        <button className="btn" type="submit" disabled={busy}>{busy ? "Signing in..." : "Sign In"}</button>
      </div>
    </form>
  );
}
