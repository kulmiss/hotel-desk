/** Says that the server can be reached, and since when it runs. Screens ask it before they refresh themselves. */
export const dynamic = "force-dynamic";
export const GET = () => new Response(null, { status: 204, headers: { "Cache-Control": "no-store", "X-Since": String(Math.round(performance.timeOrigin)) } });
