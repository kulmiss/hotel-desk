"use client";
import { startTransition, useActionState, useState, type FormEvent } from "react";
import { signInAction } from "@/actions/auth";

export function LoginForm() {
  const [state, action, busy] = useActionState(signInAction, { error: "" }), [username, setUsername] = useState("");
  // with "action" alone, a wrong password would also untick Remember Me
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const typed = new FormData(e.currentTarget);
    startTransition(() => action(typed));
  };
  return (
    <form className="card stack" action={action} onSubmit={submit} style={{ padding: 20 }}>
      <p style={{ margin: 0, textAlign: "center" }}>Sign in to start your session</p>
      <label className="fl">Username<input className="in" name="username" autoComplete="username" autoCapitalize="none" required value={username} onChange={(e) => setUsername(e.target.value)} /></label>
      <label className="fl">Password<input className="in" name="password" type="password" autoComplete="current-password" required /></label>
      {state.error && <p role="alert" className="err">{state.error}</p>}
      <div className="row between">
        <label className="row"><input type="checkbox" name="remember" style={{ width: 17, height: 17 }} />Remember Me</label>
        <button className="btn" type="submit" disabled={busy}>{busy ? "Signing in..." : "Sign In"}</button>
      </div>
    </form>
  );
}
