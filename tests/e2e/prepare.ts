import { db } from "../../src/server/db";
import { hashPassword } from "../../src/server/password";
import { migrate } from "../../src/server/migrate";
import postgres from "postgres";

// an empty system with only a superadmin
const url = process.env.DATABASE_URL!;
if (!new URL(url).pathname.endsWith("_test")) throw new Error("The name of the test database must end in _test");
const sql = postgres(url, { max: 1, onnotice: () => {} });
await sql.unsafe("drop schema public cascade; create schema public");
await sql.end();
await migrate();
await db()`insert into users ${db()({ username: "superadmin", name: "Superadmin", isSuperadmin: true, passwordHash: await hashPassword(process.env.E2E_PASSWORD!) })}`;
await db().end();
