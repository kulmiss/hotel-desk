/** Says only that the server can be reached. Screens ask it before they refresh themselves. */
export const dynamic = "force-dynamic";
export const GET = () => new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
