import { requireHotel } from "@/server/session";
import { listRoomTypes } from "@/server/services/rooms";
import { Shell, type MenuGroup } from "@/components/Shell";
import { HotelProvider } from "@/components/hotel/HotelProvider";
import { screensFor } from "@/lib/permissions";

export default async function HotelLayout({ children, params }: LayoutProps<"/h/[hotel]">) {
  const { hotel } = await params, ctx = await requireHotel(hotel), types = await listRoomTypes(ctx), screens = screensFor(ctx.permissions);
  const groups: MenuGroup[] = ([["PMS", "half"], ["Analytics", "cashbox"]] as const).map(([label, icon]) => ({
    label, icon, items: screens.filter((s) => s.group === label).map((s) => ({ label: s.label, icon: s.icon, href: `/h/${ctx.hotel.slug}/${s.path}` })),
  })).filter((g) => g.items.length);
  const { slug, name, city, currency, timeZone } = ctx.hotel;
  return (
    <Shell place={{ name, sub: city }} me={{ username: ctx.user.username, role: ctx.role }} groups={groups} visiting={ctx.user.isSuperadmin}>
      <HotelProvider hotel={{ slug, name, city, phone: ctx.hotel.phone, currency, timeZone }} serverTime={new Date().getTime()} username={ctx.user.username} permissions={ctx.permissions} types={[...types]}>{children}</HotelProvider>
    </Shell>
  );
}
