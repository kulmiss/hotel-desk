// Creates the superadmin, or sets a new password if the username exists.
// With --only-new it does nothing when there already is a superadmin.
// SUPERADMIN_USERNAME and SUPERADMIN_PASSWORD come from the environment, never from the code.
import { db } from "../src/server/db";
import { hashPassword, passwordProblem } from "../src/server/password";

if (process.argv.includes("--only-new") && (await db()`select 1 from users where is_superadmin limit 1`).length) {
  console.log("There already is a superadmin");
  process.exit(0);
}
const username = (process.env.SUPERADMIN_USERNAME ?? "superadmin").trim().toLowerCase();
const password = process.env.SUPERADMIN_PASSWORD ?? "";
const problem = passwordProblem(password);
if (problem) {
  console.error(`Set SUPERADMIN_PASSWORD first. ${problem}`);
  process.exit(1);
}
const passwordHash = await hashPassword(password);
const [old] = await db()`select id, is_superadmin from users where username = ${username}`;
if (old && !old.isSuperadmin) {
  console.error(`${username} belongs to a hotel. Choose another SUPERADMIN_USERNAME`);
  process.exit(1);
}
if (old) {
  await db()`update users set password_hash = ${passwordHash}, status = 'Active' where id = ${old.id}`;
  await db()`delete from sessions where user_id = ${old.id}`;
} else await db()`insert into users ${db()({ username, name: "Superadmin", isSuperadmin: true, passwordHash })}`;
console.log(`${username} can sign in now`);
await db().end();
