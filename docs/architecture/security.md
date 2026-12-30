# Sign-in and security

## Passwords

- Stored only as scrypt hashes, in `src/server/password.ts`.
- At least 8 characters.
- After 10 wrong passwords for a username within 15 minutes, sign-in for it is paused.
- An unknown username and a wrong password give the same message.

Changing your own password signs out your other devices. When the superadmin resets a password, that person is signed out everywhere.

## Sessions

- The browser holds a random token in a cookie that page scripts cannot read. The database holds only a hash of it.
- A session lasts 12 hours, or 30 days with **Remember Me**.
- Disabling a username or suspending a hotel ends its sessions at once.

::: warning Real use needs HTTPS
With `npm start`, the session cookie is sent only over HTTPS. On a plain `http://` address other than `localhost`, signing in will not work. Safari refuses it on `localhost` too, so use another browser there.
:::

## Permissions

Every page and every action checks the role on the server. See [Roles and permissions](../concepts/access).

## Activity log

Sign-ins and every change are recorded with the time, the username and the details. The database refuses to change or delete a line.

- `logHotel()` records what happens in a hotel. The hotel sees it under **Logs**.
- `logSuperadmin()` records what the superadmin does. Only the superadmin sees it.
