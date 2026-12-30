# Architecture overview

%PRODUCT% is one Next.js app and one PostgreSQL database. There is no separate API server: pages read data on the server, and changes go through server actions.

## Where things are

| Folder | Contents |
| --- | --- |
| `src/config/app.ts` | Product name, currencies, time zones, payment types and other lists |
| `src/app` | Pages: `login`, `admin` for the superadmin, and `h/[hotel]` for hotel screens |
| `src/actions` | Everything the browser may ask the server to do |
| `src/server` | Database, sessions, passwords and the permission checks |
| `src/server/services` | The business rules and the SQL |
| `src/lib` | Small functions without a database: dates, money, permissions, analytics |
| `src/components` | Shared parts of the screen, such as the data table and booking windows |
| `db/migrations` | Database changes, applied in order |
| `scripts` | The commands for setting up a database |

## What happens when a page opens

1. The address holds the hotel, as in `/h/garden-inn/expenses`.
2. The page calls `requireHotel(slug, "Expenses")`. It checks the session, the hotel and the role.
3. The page calls a service, such as `listMoney(ctx, …)`.
4. The service runs its SQL inside `inHotel(ctx, …)`, so PostgreSQL returns only that hotel's rows.

Someone who opens another hotel's address sees "not found", the same as for a hotel that does not exist.

## What happens when someone saves

1. The browser calls a server action from `src/actions`.
2. `hotelAction` checks the session and the permission, then checks the input with a Zod schema.
3. The service makes the change and writes the activity log in the same transaction, so both are saved or neither is.
4. The action returns `{ ok: true, message }` or `{ ok: false, error }`, and the screen refreshes.

A rule the person can fix is thrown as `UserError`, and its message is shown to them. Any other error is logged on the server, and the person sees only a general message.

## Dates and money

- **A hotel day** is plain text such as `2026-12-28`. "Today" depends on the hotel's time zone, so use `today(ctx)`, never the server's date.
- **A moment** is stored with its time zone and handled as ISO text.
- **Money** has two decimals. Use the helpers in `src/lib/money.ts` to round and show it.

## How screens stay up to date

Dashboard, Stay View, Rooms View, Reservation and Room Types ask the server for new data every minute (`useLiveRefresh` in `src/components/hotel/bits.tsx`).

They first ask `/online`, a very small answer. Without that answer they do **not** refresh. They also wait while a window is open and:

- the server was updated or restarted, or
- the person is no longer signed in.

In these cases the browser would load another page, and everything typed in the window would be gone. Submit then says what happened.
