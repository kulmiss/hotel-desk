# Run the tests

There are two sets: rules and database tests ([Vitest](https://vitest.dev/)), and browser tests ([Playwright](https://playwright.dev/)). Both need PostgreSQL.

## Set up a test database

The tests empty their database every time, so give them their own. For safety, its name must end in `_test`. In `psql` as a PostgreSQL administrator:

```sql
create database hotel_desk_test owner hotel_desk;
```

Then set `TEST_DATABASE_URL` in `.env`:

```text
TEST_DATABASE_URL=postgres://hotel_desk:your-password@localhost:5432/hotel_desk_test
```

## Rules and database tests

```sh
npm test
```

| File | What it checks |
| --- | --- |
| `tests/lib.test.ts` | Small functions: dates, money, permissions, analytics |
| `tests/bookings.test.ts` | Bookings, payments and rooms, including people working at the same moment |
| `tests/access.test.ts` | Sign-in, roles, and that hotels cannot see each other |

To run one file, use `npx vitest run tests/bookings.test.ts`.

## Browser tests

These open the built app in a real browser and work through a hotel's day.

```sh
npx playwright install chromium   # only the first time
npm run build
npm run test:e2e
```

Build again after you change the app, because these tests use the last build. They run on port 3100.

## Add a test

`tests/helpers.ts` does the setup. `newHotel()` gives each test file its own hotel, with rooms 101 to 103 and 201:

```ts
import { beforeAll, expect, it } from "vitest";
import { newHotel, refused, type TestHotel } from "./helpers";

let h: TestHotel;
beforeAll(async () => { h = await newHotel(); });

it("refuses a room that is already booked", async () => {
  const id = await h.book(101, 0, 2); // two nights from today
  expect((await h.get(id)).status).toBe("Assigned");
  await refused(h.book(101, 1, 3), "Room 101 is not available");
});
```

## On GitHub

Every pull request runs lint, the type check, the build and both sets of tests. The steps are in `.github/workflows/ci.yml`.
