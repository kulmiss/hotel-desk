# Hotels and currency

::: info Agreed, not built yet
These are the rules the app is being built to follow.
:::

## One system, many hotels

There is no limit on the number of hotels. Only the superadmin can add one.

## Each hotel sees only its own data

A signed-in staff member belongs to one hotel and must never see or change another hotel's data. When you add a feature, treat this as a requirement on every read and every write, not only on what the screen shows.

## Currency

The superadmin sets the currency for each hotel, such as ETB or USD. Do not assume a currency in code: use the hotel's own.
