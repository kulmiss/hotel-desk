-- A guest who stays longer than booked pays every extra night at the same rate. The nights are
-- counted by the hotel's own calendar, and grow by one each day until the guest is checked out.
-- Only "nights" changed in this view, and everything that is calculated from it follows.
create or replace view booking_rows with (security_invoker = true) as
select b.*,
  g.name as guest_name, g.phone, g.email, g.id_type, g.id_number, g.country,
  t.name as room_type, r.number as room_no,
  n.nights,
  b.rate * n.nights as room_amount,
  s.services,
  greatest(0, b.rate * n.nights + s.services - b.discount) as total,
  p.paid,
  case when b.status in ('Cancelled', 'No Show') then 0
    else greatest(0, b.rate * n.nights + s.services - b.discount) - p.paid end as balance
from bookings b
join hotels h on h.id = b.hotel_id
join guests g on g.id = b.guest_id
join room_types t on t.id = b.room_type_id
left join rooms r on r.id = b.room_id
cross join lateral (select coalesce(b.charged_nights, greatest(1, b.check_out - b.check_in,
  case when b.status = 'Checked in' then (now() at time zone h.time_zone)::date - b.check_in end)) as nights) n
cross join lateral (select coalesce(sum(qty * amount), 0) as services from booking_services where booking_id = b.id) s
cross join lateral (select coalesce(sum(amount), 0) as paid from payments where booking_id = b.id) p;
