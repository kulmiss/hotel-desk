import { migrate } from "../src/server/migrate";
import { db } from "../src/server/db";

const done = await migrate();
console.log(done.length ? `Applied: ${done.join(", ")}` : "The database is up to date");
await db().end();
