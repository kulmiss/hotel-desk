import postgres from "postgres";

const connect = () => {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set. Copy .env.example to .env and fill it in.");
  return postgres(url, {
    max: Number(process.env.DATABASE_POOL_SIZE ?? 10),
    transform: { ...postgres.camel, undefined: null },
    onnotice: () => {},
    types: {
      // money has 2 decimals, so it is exact enough as a number up to 90 trillion
      numeric: { to: 1700, from: [1700, 20], serialize: String, parse: Number },
      day: { to: 1082, from: [1082], serialize: (v: string) => v, parse: (v: string) => v },
      moment: { to: 1184, from: [1184], serialize: (v: string | Date) => new Date(v).toISOString(), parse: (v: string) => new Date(v).toISOString() },
    },
  });
};

const store = globalThis as unknown as { hotelDeskSql?: ReturnType<typeof connect> };

/**
 * Full access to every hotel. Only for signing in, the superadmin area and scripts.
 * Hotel screens must use inHotel() from ./tenant instead.
 */
export const db = () => (store.hotelDeskSql ??= connect());

type Sql = ReturnType<typeof connect>;
export type Tx = Parameters<Parameters<Sql["begin"]>[1]>[0];
