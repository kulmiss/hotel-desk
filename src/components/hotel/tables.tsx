"use client";
import { bookingLogsAction, guestStaysAction } from "@/actions/hotel";
import { DataTable } from "@/components/DataTable";
import { Dialog } from "@/components/ui";
import { bookingColumns, logColumns } from "./columns";
import { useHotel } from "./HotelProvider";
import { useLoad } from "./useLoad";

function TableWindow({ title, close, error, children }: { title: string; close: () => void; error?: string; children: React.ReactNode }) {
  return (
    <Dialog label={title} onClose={close} width={980}>
      <div className="ph"><h2 className="h1">{title}</h2><button type="button" className="btn" onClick={close}>← Back</button></div>
      {children && error && <p className="note err" role="alert">{error}</p>}
      {children ?? <p className="note">{error ?? "Loading..."}</p>}
    </Dialog>
  );
}
export function BookingLogsWindow({ id, close }: { id: string; close: () => void }) {
  const h = useHotel(), { data, error } = useLoad(() => bookingLogsAction(h.hotel.slug, { id }), `${id} ${h.version}`);
  return <TableWindow title="Logs" close={close} error={error}>{data && <DataTable title="Logs" rows={data} rowKey={(l) => l.id} columns={logColumns(h)} />}</TableWindow>;
}
export function GuestStaysWindow({ guest, close }: { guest: { id: string; name: string }; close: () => void }) {
  const h = useHotel(), c = bookingColumns(h), { data, error } = useLoad(() => guestStaysAction(h.hotel.slug, { id: guest.id }), `${guest.id} ${h.version}`);
  const title = `Previous Stays: ${guest.name}`;
  return <TableWindow title={title} close={close} error={error}>{data && <DataTable title={title} rows={data} rowKey={(b) => b.id} columns={[c.ref, c.room, c.type, c.checkIn, c.checkOut, c.nights, c.status, c.total]} />}</TableWindow>;
}
