export const NO_SERVER = "Could not reach the server. Check the internet and try again";
/** Asks the server for the smallest answer. Without it, some steps would end on an error page. */
export const reachable = () => fetch("/online", { cache: "no-store", signal: AbortSignal.timeout(5000) }).then((r) => r.status === 204, () => false);
