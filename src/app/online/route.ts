import { currentUser } from "@/server/session";

/** Says that the server can be reached, since when it runs, and if this person is still signed in. Screens ask it before they refresh themselves. */
export const dynamic = "force-dynamic";
export const GET = async () => new Response(null, {
  status: 204,
  headers: { "Cache-Control": "no-store", "X-Since": String(Math.round(performance.timeOrigin)), "X-Signed-In": (await currentUser()) ? "yes" : "no" },
});
