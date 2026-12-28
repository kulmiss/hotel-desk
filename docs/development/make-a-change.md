# Make a change

First [run the app](../guide/getting-started) with sample hotels. Then use the recipe that fits.

## Change a list or the name

The product name, currencies, time zones, services and expense categories are in `src/config/app.ts`. Change them there and every screen follows.

::: warning
Payment types are also fixed in the database. A new one needs a [migration](../architecture/database#migrations) that changes the check on `payments` and `expenses`.
:::

## Add something people can do

**1. Write the rule** in `src/server/services`. Use `inHotel`, throw `UserError` for mistakes people can fix, and write the log in the same transaction:

```ts
export const setVip = (ctx: HotelContext, id: string, vip: boolean) =>
  inHotel(ctx, async (tx) => {
    const [g] = await tx<{ name: string }[]>`
      update guests set vip = ${vip} where id = ${id} returning name`;
    if (!g) throw new UserError("This guest no longer exists");
    await logHotel(tx, ctx, "Edit Guest", vip ? "Marked VIP" : "VIP removed", { guestName: g.name });
    return g.name;
  });
```

**2. Expose it** in `src/actions/hotel.ts`, with the permission it needs and a schema for its input:

```ts
export const setVipAction = hotelAction(
  [["Guests", "edit"]],
  z.object({ id: f.id, vip: z.boolean() }),
  async (ctx, i) => ({ message: `${await guests.setVip(ctx, i.id, i.vip)} saved`, data: undefined }),
);
```

If you list more than one permission, any one of them is enough. For an action that only reads, pass `{ reads: true }` last, so the screen does not refresh.

**3. Call it** from the screen, with the hotel's slug first:

```ts
const result = await setVipAction(hotel.slug, { id, vip: true });
```

## Add a screen

1. Add it to `MODULES` in `src/lib/permissions.ts`, with the actions it has.
2. Add it to `SCREENS` in the same file. That puts it in the menu.
3. Create `src/app/h/[hotel]/your-screen/page.tsx`, and start it with `await requireHotel(slug, "Your Screen")`.
4. As the superadmin, switch the permission on for the roles that need it. Existing roles do not get it by themselves.

## Before you open a pull request

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
```

- Add a test for a new rule. See [Run the tests](./tests).
- Try it as a role that should **not** be allowed, not only as Hotel Admin.
- Try it in two hotels, and check that nothing crosses over.
- Update these docs in the same pull request.
