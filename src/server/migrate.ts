import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { db } from "./db";

/** Runs every file in db/migrations that this database has not had yet, in order. */
export async function migrate(dir = path.join(process.cwd(), "db/migrations")) {
  const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
  return db().begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(7261001)`;
    await tx`create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())`;
    const had = new Set((await tx<{ name: string }[]>`select name from schema_migrations`).map((r) => r.name));
    const todo = files.filter((f) => !had.has(f));
    for (const f of todo) {
      await tx.unsafe(await readFile(path.join(dir, f), "utf8"));
      await tx`insert into schema_migrations (name) values (${f})`;
    }
    return todo;
  });
}
