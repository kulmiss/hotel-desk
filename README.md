# Hotel Desk

A web app for running hotels: rooms, guests, bookings, payments, expenses, reports and analytics.
One installation serves many hotels, and each hotel sees only its own data.

- **Superadmin** adds hotels, sets each hotel's currency and time zone, defines roles, and creates usernames.
- **Hotel staff** sign in with a username and see the screens their role allows.

Built with Next.js, TypeScript and PostgreSQL (15 or newer).

## Run it on your computer

You need Node.js 22 or newer and PostgreSQL.

```bash
npm install
cp .env.example .env          # then fill in DATABASE_URL and SUPERADMIN_PASSWORD
npm run db:migrate            # creates the tables
npm run create-superadmin     # creates the first login
npm run db:seed-demo          # optional: made-up hotels to try, only in an empty database
npm run dev                   # http://localhost:3000
```

The database user must own the database and have the `CREATEROLE` right, because the first migration creates the
`hotel_tenant` role.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the app for development |
| `npm run build` then `npm start` | Builds and runs the app for real use |
| `npm run lint`, `npm run typecheck` | Checks the code |
| `npm test` | Rules and database tests. Needs `TEST_DATABASE_URL`; it is emptied every time |
| `npm run test:e2e` | Browser tests against a built app. Uses `TEST_DATABASE_URL` too |
| `npm run db:migrate` | Applies new files from `db/migrations` |
| `npm run create-superadmin` | Creates the superadmin, or gives it a new password |

## Where things are

| Folder | Contents |
| --- | --- |
| `src/config/app.ts` | Product name, currencies, payment types and other lists |
| `src/app` | Pages: `login`, `admin` (superadmin) and `h/[hotel]` (hotel screens) |
| `src/actions` | What the browser may ask the server to change. Each one checks the role |
| `src/server/services` | The rules and the database queries |
| `src/lib` | Small functions without a database: dates, money, permissions, analytics |
| `src/components` | Shared screen parts, such as the data table and booking windows |
| `db/migrations` | Database changes, applied in order. Never edit one that was already used; add a new file |

## How hotels are kept apart

Hotel screens run their queries through `inHotel()` in `src/server/tenant.ts`. It switches to the `hotel_tenant`
database role, and PostgreSQL's row level security then hides every row of the other hotels, even if a query forgets to
filter. Only sign-in, the superadmin area and scripts use `db()` directly.

## Rules worth knowing

- The database itself refuses two bookings for one room on the same night.
- Recorded payments, expenses and log lines cannot be edited or deleted by the app.
- An early check-out frees the room but keeps the booked nights on the invoice.
- Passwords are stored as scrypt hashes. Secrets live in `.env`, which is never committed.
