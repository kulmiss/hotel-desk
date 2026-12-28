import postgres from "postgres";
import { db } from "../src/server/db";
import { migrate } from "../src/server/migrate";

try { process.loadEnvFile(); } catch { /* no .env file: CI sets the variables itself */ }

/** Empties the test database and builds it again. Refuses any database whose name does not end in _test. */
export async function resetTestDatabase() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error("Set TEST_DATABASE_URL to a database that the tests may empty");
  if (!new URL(url).pathname.endsWith("_test")) throw new Error("The name of the test database must end in _test");
  process.env.DATABASE_URL = url;
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  await sql.unsafe("drop schema public cascade; create schema public");
  await sql.end();
  await migrate();
  await db().end();
}
