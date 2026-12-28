export type Result<T = undefined> = { ok: true; message?: string; data: T } | { ok: false; error: string };

/** A mistake the person can fix. Its message is shown on the screen; any other error is not. */
export class UserError extends Error {}
