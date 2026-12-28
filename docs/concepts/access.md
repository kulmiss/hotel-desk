# Roles and permissions

People sign in with a username. Each hotel username has one hotel and one role, and the role decides what the person can do.

## Who controls access

Only the superadmin can create or change roles, create usernames, change someone's role, reset a password or disable someone. A hotel can only view its staff and roles, and contacts the superadmin when something must change.

Roles are shared by all hotels, so changing a role changes it everywhere.

## Permissions

A permission is a screen plus an action. These are all of them, from `src/lib/permissions.ts`:

| Screen | View | Add | Edit | Delete |
| --- | :-: | :-: | :-: | :-: |
| Dashboard | ✓ | | | |
| Stay View | ✓ | | | |
| Rooms View | ✓ | | | |
| Reservation | ✓ | ✓ | ✓ | ✓ |
| Payments | ✓ | ✓ | | |
| Guests | ✓ | | ✓ | |
| Reports | ✓ | | | |
| Expenses | ✓ | ✓ | | |
| Logs | ✓ | | | |
| Staff | ✓ | | | |
| Room Types | ✓ | ✓ | ✓ | ✓ |
| Analytics | ✓ | | | |

Checking a guest in or out needs **Reservation: Edit**. Cancelling a booking needs **Reservation: Delete**. Any other action on a screen also gives View.

## Roles in a new system

| Role | Meant for |
| --- | --- |
| Hotel Admin | Everything in the hotel |
| Manager | Everything, except adding or deleting room types |
| Reception | Dashboard, bookings, guests and payments, without cancelling |
| Accountant | Dashboard, payments, expenses, reports and analytics |

The superadmin can change these and add more. **Hotel Admin** cannot be renamed or deleted, because every new hotel's first username gets it.

## Checking a permission

| Where | How |
| --- | --- |
| A page | `await requireHotel(slug, "Guests")` |
| An action | `hotelAction([["Guests", "edit"]], schema, work)` |
| Showing a button | `allows(permissions, "Guests", "edit")` |

Hiding a button only keeps the screen tidy. The check in the action is what protects the data.
