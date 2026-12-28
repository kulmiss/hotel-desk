# Introduction

%PRODUCT% is a web app for running hotels. One installation serves many hotels, and each hotel sees only its own data.

::: warning Early days
The app is being built now. These docs describe only what has been built or agreed, and say which is which. Check [Build status](./status) first.
:::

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

The app is planned as a [Next.js](https://nextjs.org/docs) project in [TypeScript](https://www.typescriptlang.org/docs/), with a [PostgreSQL](https://www.postgresql.org/docs/) database.
