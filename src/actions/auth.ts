"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE, currentUser, homeOf } from "@/server/session";
import { changePassword, findSession, signIn, signOut } from "@/server/services/auth";
import { UserError, type Result } from "@/lib/result";

export async function signInAction(_: { error: string }, form: FormData): Promise<{ error: string }> {
  let home = "/login";
  try {
    const remember = form.get("remember") === "on";
    const { token, expiresAt } = await signIn(String(form.get("username") ?? ""), String(form.get("password") ?? ""), remember);
    (await cookies()).set(COOKIE, token, {
      httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/",
      ...(remember ? { maxAge: Math.round((expiresAt.getTime() - Date.now()) / 1000) } : {}),
    });
    const user = await findSession(token);
    if (user) home = homeOf(user);
  } catch (e) {
    if (e instanceof UserError) return { error: e.message };
    console.error(e);
    return { error: "Something went wrong. Please try again" };
  }
  redirect(home);
}

export async function signOutAction() {
  const jar = await cookies(), token = jar.get(COOKIE)?.value;
  if (token) await signOut(token);
  jar.delete(COOKIE);
  redirect("/login");
}

export async function changePasswordAction(i: { current: string; next: string }): Promise<Result> {
  const user = await currentUser(), token = (await cookies()).get(COOKIE)?.value;
  if (!user || !token) return { ok: false, error: "Your session has ended. Sign in again" };
  try {
    await changePassword(user.id, token, String(i.current), String(i.next));
    return { ok: true, message: "Password changed", data: undefined };
  } catch (e) {
    if (e instanceof UserError) return { ok: false, error: e.message };
    console.error(e);
    return { ok: false, error: "Something went wrong. Please try again" };
  }
}
