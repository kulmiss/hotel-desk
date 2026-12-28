# Introduction

%PRODUCT% is a web app for running hotels. One installation serves many hotels, and each hotel sees only its own data.

## Who uses it

- **The superadmin** runs the whole system: adds hotels, sets their currency, and creates roles and usernames.
- **Hotel staff** sign in with a username and see the parts their role allows.

## What it covers

Dashboard, bookings, rooms, guests, payments and invoices, expenses, staff, activity logs, reports and analytics.

## What it does not cover

These were left out of the first version on purpose:

- Company accounts
- Housekeeping
- Online payments
- Syncing with booking sites
- SMS and WhatsApp messages

It also needs an internet connection at all times, and the interface is in English only.

## Technology

| Part | Used for |
| --- | --- |
| [Next.js](https://nextjs.org/docs) 16 with [React](https://react.dev/) 19 | Pages and server actions |
| [TypeScript](https://www.typescriptlang.org/docs/) | All app code |
| [PostgreSQL](https://www.postgresql.org/docs/) 15 or newer | Data, and keeping hotels apart |
| [postgres](https://github.com/porsager/postgres) | Writing SQL directly, with no ORM |
| [Zod](https://zod.dev/) | Checking everything the browser sends |

Next: [run it with Docker](./docker), or [set it up for changing the code](./getting-started).
