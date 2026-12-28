# Database

## Tables

| Tables | Contents |
| --- | --- |
| `hotels`, `roles`, `users` | Hotels, the shared roles, and usernames |
| `sessions`, `login_failures` | Who is signed in, and recent wrong passwords |
| `activity_logs` | Who changed what |
| `room_types`, `rooms`, `maintenance` | Rooms, and the dates they are out of order |
| `guests`, `guest_photos` | Guest profiles and photo IDs |
| `bookings`, `booking_guests`, `booking_services` | Stays, additional guests, and extras such as laundry |
| `payments`, `expenses` | Money in and out |
| `hotel_counters` | The next booking and receipt number of each hotel |

`booking_rows` is a view with one row per booking and everything the screens need, including nights, total, paid and balance. Read bookings from it so every screen shows the same numbers.

## How hotels are kept apart

Hotel data is protected by PostgreSQL itself, not only by the app's code:

1. Every table with hotel data has a `hotel_id`.
2. `inHotel()` in `src/server/tenant.ts` starts a transaction, sets the current hotel, and switches to the database role `hotel_tenant`.
3. Row level security then hides every other hotel's rows, even if a query forgets to filter.
4. Foreign keys include `hotel_id`, so a row cannot point at another hotel's data.

```ts
import { inHotel, type HotelContext } from "@/server/tenant";

export const countGuests = (ctx: HotelContext) =>
  inHotel(ctx, (tx) => tx<{ n: number }[]>`select count(*)::int as n from guests`);
```

::: warning
`db()` sees every hotel. Use it only for signing in, the superadmin area and scripts, never for a hotel screen.
:::

## What the database refuses

- Two bookings for one room on the same night
- Two guests checked in to one room at once
- Overlapping out-of-order dates for one room
- Any change to a line in the activity log
- Changing or deleting a payment or an expense from a hotel screen

## Migrations

`npm run db:migrate` runs every file in `db/migrations` that the database has not had yet, in name order. If one fails, none of that run is kept.

To change the database, add a new file with the next number, such as `0003_add_something.sql`. Never edit a file that has already been used: databases that ran it will not run it again.

A new table for hotel data needs all of these:

```sql
create table notes (
  id uuid primary key default gen_random_uuid(),
  hotel_id uuid not null references hotels (id),
  body text not null
);
create index notes_hotel_idx on notes (hotel_id);

alter table notes enable row level security;
create policy own_hotel on notes to hotel_tenant
  using (hotel_id = current_hotel_id())
  with check (hotel_id = current_hotel_id());
grant select, insert on notes to hotel_tenant;
```

Grant only what the app needs.
