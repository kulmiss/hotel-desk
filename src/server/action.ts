import "server-only";
import { refresh } from "next/cache";
import { z } from "zod";
import { currentUser, hotelContext } from "./session";
import type { HotelContext } from "./tenant";
import type { SessionUser } from "./services/auth";
import { allows, type Action, type Module } from "@/lib/permissions";
import { UserError, type Result } from "@/lib/result";

type Done<T> = { message?: string; data: T };
type Permission = [module: Module, action?: Action];

async function run<S extends z.ZodType, T>(schema: S, input: unknown, reads: boolean, work: (i: z.output<S>) => Promise<Done<T>>): Promise<Result<T>> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  try {
    const done = await work(parsed.data);
    if (!reads) refresh();
    return { ok: true, ...done };
  } catch (e) {
    if (e instanceof UserError) return { ok: false, error: e.message };
    const code = (e as { code?: string }).code;
    // the database refused a double booking that slipped past the checks
    if (code === "23P01" || (code === "23505" && String(e).includes("one_guest_in_room"))) return { ok: false, error: "This room was just taken. Choose another room" };
    // the first try with this window was still busy
    if (code === "23505" && String(e).includes("_pkey")) return { ok: false, error: "This was already saved. Close this window and check" };
    if (code === "40P01" || code === "40001" || code === "23503") return { ok: false, error: "Someone else saved at the same moment. Try again" };
    if (code === "22003") return { ok: false, error: "This amount is too large" };
    if (code === "22021") return { ok: false, error: "The text has a letter that cannot be saved. Type it again" };
    console.error(e);
    return { ok: false, error: "Something went wrong. Nothing was saved. Please try again" };
  }
}
const ended: Result<never> = { ok: false, error: "Your session has ended. Sign in again in a new tab, so that what you typed here stays" };

/** A change inside one hotel. The person needs one of the permissions. */
export function hotelAction<S extends z.ZodType, T = undefined>(
  need: Permission[], schema: S, work: (ctx: HotelContext, i: z.output<S>) => Promise<Done<T>>, o: { reads?: boolean } = {},
) {
  return async (slug: string, input: z.input<S>): Promise<Result<T>> => {
    const ctx = await hotelContext(String(slug));
    if (!ctx) return ended;
    if (!need.some(([m, a]) => allows(ctx.permissions, m, a))) return { ok: false, error: "Your role cannot do this" };
    return run(schema, input, !!o.reads, (i) => work(ctx, i));
  };
}

export function superadminAction<S extends z.ZodType, T = undefined>(schema: S, work: (u: SessionUser, i: z.output<S>) => Promise<Done<T>>) {
  return async (input: z.input<S>): Promise<Result<T>> => {
    const u = await currentUser();
    if (!u) return ended;
    if (!u.isSuperadmin) return { ok: false, error: "Only the superadmin can do this" };
    return run(schema, input, false, (i) => work(u, i));
  };
}
