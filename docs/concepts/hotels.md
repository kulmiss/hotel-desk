# Hotels and currency

## One system, many hotels

There is no limit on the number of hotels. Only the superadmin can add one, and adding it also creates its first username, with the **Hotel Admin** role.

Each hotel has a **Hotel ID**, which is part of its address: `garden-inn` gives `/h/garden-inn/dashboard`. It cannot be changed later.

## Each hotel sees only its own data

A staff member belongs to one hotel and can never see or change another. [The database enforces this](../architecture/database#how-hotels-are-kept-apart).

The superadmin can open any hotel and has every permission in it.

## Currency and time zone

The superadmin sets both for each hotel. The choices are in `src/config/app.ts`.

- **Currency** decides how amounts are labelled. Changing it does not convert amounts that are already saved.
- **Time zone** decides when a new day starts for that hotel, which affects check-in, check-out and reports.

## Suspending a hotel

Suspending signs out everyone in the hotel and stops them signing in. Nothing is deleted, and the superadmin can activate it again.
