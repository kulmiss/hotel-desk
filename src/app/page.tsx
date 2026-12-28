import { redirect } from "next/navigation";
import { currentUser, homeOf } from "@/server/session";

export default async function Home() {
  const u = await currentUser();
  redirect(u ? homeOf(u) : "/login");
}
