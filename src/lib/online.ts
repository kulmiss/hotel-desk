export const NO_SERVER = "Could not reach the server. Check the internet and try again";
/** Asks the server for the smallest answer: since when it runs, or "" when it cannot be reached. */
export const runningSince = () => fetch("/online", { cache: "no-store", signal: AbortSignal.timeout(5000) }).then((r) => (r.status === 204 ? r.headers.get("X-Since") ?? "yes" : ""), () => "");
/** Without the server, some steps would end on an error page. */
export const reachable = async () => !!(await runningSince());
