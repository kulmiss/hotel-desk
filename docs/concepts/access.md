# Roles and usernames

::: info Agreed, not built yet
These are the rules the app is being built to follow.
:::

People sign in with a username. Each hotel username has one hotel and one role, and the role decides what the person can do.

## Who can do what

| Action | Superadmin | Hotel admin | Other hotel staff |
| --- | --- | --- | --- |
| Add hotels and set currency | Yes | No | No |
| Create and change roles and permissions | Yes | No | No |
| Create usernames | Yes | No | No |
| Change someone's role, or disable them | Yes | No | No |
| View the hotel's staff list | Yes | View only | Depends on role |

A hotel that needs a new username or a role change contacts the superadmin.

::: tip For developers
Check permissions on the server for every action. Hiding a button is not enough.
:::

## Activity log <Badge type="warning" text="Coming" />

The app will record who changed what. The details will be documented when it is built.
