# Getting started

This sets up the app for changing the code, with sample hotels to try.

::: tip Only want to run it?
[Run with Docker](./docker) is easier. It also covers Windows with WSL Ubuntu.
:::

## What you need

- [Git](https://git-scm.com/downloads)
- [Node.js](https://nodejs.org/) 22 or newer
- [PostgreSQL](https://www.postgresql.org/download/) 15 or newer, running on your computer

## 1. Get the code

```sh
git clone https://github.com/kulmiss/hotel-desk.git
cd hotel-desk
npm install
```

## 2. Create a database

Open `psql` as a PostgreSQL administrator (`psql -U postgres`) and run this with a password of your own:

```sql
create role hotel_desk login createrole password 'choose-a-password';
create database hotel_desk owner hotel_desk;
```

The user must own the database and have `createrole`, because the first migration creates a second role that [keeps hotels apart](../architecture/database#how-hotels-are-kept-apart).

## 3. Fill in the settings

```sh
cp .env.example .env
```

Then edit `.env`:

| Setting | What it is |
| --- | --- |
| `DATABASE_URL` | `postgres://hotel_desk:your-password@localhost:5432/hotel_desk` |
| `SUPERADMIN_USERNAME` | The first login. `superadmin` unless you change it |
| `SUPERADMIN_PASSWORD` | Its password, at least 8 characters |
| `TEST_DATABASE_URL` | Only for [the tests](../development/tests). You can leave it for now |
| `DATABASE_POOL_SIZE` | Optional. The most database connections to open, 10 by default |

Git ignores `.env`. Never commit it.

## 4. Create the tables and the first login

```sh
npm run db:migrate
npm run create-superadmin
```

`create-superadmin` can be run again to set a new password. That also signs the superadmin out everywhere.

## 5. Add sample hotels (optional)

```sh
npm run db:seed-demo
```

This adds two made-up hotels with rooms, guests, bookings and payments, and prints their usernames and one random password for all of them. Set `DEMO_PASSWORD` in `.env` first if you want to choose it. It refuses to run if the database already has a hotel.

::: danger
Sample data is for your own computer. Never add it to a real system.
:::

## 6. Start the app

```sh
npm run dev
```

Open <http://localhost:3000> and sign in. The superadmin starts at **Hotels**. Hotel staff start at the first screen their role allows.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the app and reloads as you edit |
| `npm run build`, then `npm start` | Builds and runs the app as it would run for real |
| `npm run typecheck` | Checks the types |
| `npm run lint` | Checks the code style and common mistakes |
| `npm test`, `npm run test:e2e` | [Run the tests](../development/tests) |
| `npm run db:migrate` | Applies database changes that this database has not had yet |
| `npm run create-superadmin` | Creates the superadmin, or gives it a new password |
| `npm run db:seed-demo` | Adds sample hotels to an empty database |

## If something goes wrong

| Message | What to do |
| --- | --- |
| `DATABASE_URL is not set` | Create `.env` from `.env.example` and fill it in |
| `permission denied to create role` | Run `alter role hotel_desk createrole;` as a PostgreSQL administrator |
| `permission denied to grant role "hotel_tenant"` | Another database user on this computer already created that role. Use that user in `DATABASE_URL` |
| `Set SUPERADMIN_PASSWORD first` | Put a password of 8 or more characters in `.env` |
| `This database already has hotels` | Sample data needs an empty database. Create a new one |
| Too many wrong passwords | Wait 15 minutes |
