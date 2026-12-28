import { createHash, randomBytes } from "node:crypto";
import { db } from "../db";
import { hashPassword, passwordProblem, verifyPassword } from "../password";
import { UserError } from "@/lib/result";
import type { Permissions } from "@/lib/permissions";

const HOUR = 36e5;
const MAX_FAILURES = 10;
const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");
let dummyHash: Promise<string> | undefined;

type LoginRow = {
  id: string; username: string; passwordHash: string; status: string; isSuperadmin: boolean;
  hotelId: string | null; hotelStatus: string | null;
};

const failed = (username: string) => db().begin(async (tx) => {
  await tx`insert into login_failures (username) values (${username})`;
  await tx`delete from login_failures where at < now() - interval '1 day'`;
});

/** Checks the username and password, and starts a session. */
export async function signIn(usernameInput: string, password: string, remember: boolean) {
  const username = usernameInput.trim().toLowerCase().slice(0, 60);
  const [{ n }] = await db()<{ n: number }[]>`
    select count(*)::int as n from login_failures where username = ${username} and at > now() - interval '15 minutes'`;
  if (n >= MAX_FAILURES) throw new UserError("Too many wrong passwords. Try again in 15 minutes");

  const [u] = await db()<LoginRow[]>`
    select u.id, u.username, u.password_hash, u.status, u.is_superadmin, u.hotel_id, h.status as hotel_status
    from users u left join hotels h on h.id = u.hotel_id where u.username = ${username}`;
  // an unknown username takes as long as a wrong password, so nobody can find out which names exist
  const right = await verifyPassword(password.slice(0, 200), u?.passwordHash ?? (await (dummyHash ??= hashPassword("-"))));
  if (!u || !right) {
    await failed(username);
    throw new UserError("Wrong username or password");
  }
  if (u.status !== "Active") throw new UserError("This username is disabled");
  if (!u.isSuperadmin && u.hotelStatus !== "Active") throw new UserError("This hotel is suspended");

  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + (remember ? 30 * 24 : 12) * HOUR);
  await db().begin(async (tx) => {
    await tx`delete from login_failures where username = ${username}`;
    await tx`delete from sessions where expires_at < now()`;
    await tx`insert into sessions ${tx({ tokenHash: hashToken(token), userId: u.id, expiresAt })}`;
    await tx`insert into activity_logs ${tx({ hotelId: u.hotelId, action: "Sign In", changedBy: u.username })}`;
  });
  return { token, expiresAt };
}

export type SessionUser = {
  id: string; username: string; name: string; isSuperadmin: boolean;
  role: string; permissions: Permissions; hotelId: string | null; hotelSlug: string | null;
};

/** The signed-in person, or null. A disabled username or suspended hotel ends the session at once. */
export async function findSession(token: string): Promise<SessionUser | null> {
  const [u] = await db()<SessionUser[]>`
    select u.id, u.username, u.name, u.is_superadmin, u.hotel_id, h.slug as hotel_slug,
      coalesce(r.name, 'All hotels') as role, coalesce(r.permissions, '{}') as permissions
    from sessions s join users u on u.id = s.user_id
    left join hotels h on h.id = u.hotel_id left join roles r on r.id = u.role_id
    where s.token_hash = ${hashToken(token)} and s.expires_at > now()
      and u.status = 'Active' and (u.is_superadmin or h.status = 'Active')`;
  return u ?? null;
}

export async function signOut(token: string) {
  await db().begin(async (tx) => {
    const [u] = await tx<{ hotelId: string | null; username: string }[]>`
      delete from sessions s using users u where s.token_hash = ${hashToken(token)} and u.id = s.user_id
      returning u.hotel_id, u.username`;
    if (u) await tx`insert into activity_logs ${tx({ hotelId: u.hotelId, action: "Sign Out", changedBy: u.username })}`;
  });
}

export async function changePassword(userId: string, token: string, current: string, next: string) {
  const [u] = await db()<{ username: string; passwordHash: string; hotelId: string | null }[]>`
    select username, password_hash, hotel_id from users where id = ${userId}`;
  const [{ n }] = await db()<{ n: number }[]>`
    select count(*)::int as n from login_failures where username = ${u.username} and at > now() - interval '15 minutes'`;
  if (n >= MAX_FAILURES) throw new UserError("Too many wrong passwords. Try again in 15 minutes");
  if (!(await verifyPassword(current.slice(0, 200), u.passwordHash))) {
    await failed(u.username);
    throw new UserError("The Current Password is wrong");
  }
  const problem = passwordProblem(next);
  if (problem) throw new UserError(problem);
  const passwordHash = await hashPassword(next);
  await db().begin(async (tx) => {
    await tx`update users set password_hash = ${passwordHash} where id = ${userId}`;
    // signs out every other device
    await tx`delete from sessions where user_id = ${userId} and token_hash <> ${hashToken(token)}`;
    await tx`insert into activity_logs ${tx({ hotelId: u.hotelId, action: "Change Password", changedBy: u.username })}`;
  });
}
