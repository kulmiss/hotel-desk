export const NO_SERVER = "Could not reach the server. Check the internet and try again";
/** Asks the server for the smallest answer: since when it runs, and if this person is still signed in. Null when it cannot be reached. */
export const askServer = () => fetch("/online", { cache: "no-store", signal: AbortSignal.timeout(5000) })
  .then((r) => (r.status === 204 ? { since: r.headers.get("X-Since") ?? "", signedIn: r.headers.get("X-Signed-In") !== "no" } : null), () => null);
/** Without the server, some steps would end on an error page. */
export const reachable = async () => !!(await askServer());
