import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentUser, homeOf } from "@/server/session";
import { APP_NAME } from "@/config/app";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Sign In" };

export default async function LoginPage() {
  const u = await currentUser();
  if (u) redirect(homeOf(u));
  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: "24px 16px", background: "#d2d6de" }}>
      <div style={{ width: "100%", maxWidth: 380, display: "grid", gap: 16 }}>
        <h1 style={{ margin: 0, textAlign: "center", fontSize: 34, fontWeight: 700, color: "#333" }}>{APP_NAME}</h1>
        <LoginForm />
      </div>
    </main>
  );
}
