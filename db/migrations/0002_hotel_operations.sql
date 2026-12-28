-- Rooms, guests, bookings, payments and expenses. Every table carries hotel_id, and every
-- foreign key includes it, so a row can never point at another hotel's data.

create extension if not exists btree_gist;

-- running numbers, one row per hotel
create table hotel_counters (
  hotel_id uuid primary key references hotels (id),
  booking_no int not null default 0,
  receipt_no int not null default 0
);
insert into hotel_counters (hotel_id) select id from hotels;
create function add_hotel_counters() returns trigger language plpgsql as $$
begin
  insert into hotel_counters (hotel_id) values (new.id);
  return new;
end $$;
create trigger hotels_counters after insert on hotels
  for each row execute function add_hotel_counters();

create table room_types (
  id uuid primary key default gen_random_uuid(),
  hotel_id uuid not null references hotels (id),
  name text not null check (name <> ''),
  rate numeric(14, 2) not null check (rate > 0),
  created_at timestamptz not null default now(),
  unique (hotel_id, id)
);
create unique index room_types_name_key on room_types (hotel_id, lower(name));

create table rooms (
  id uuid primary key default gen_random_uuid(),
  hotel_id uuid not null references hotels (id),
  room_type_id uuid not null,
  number int not null check (number > 0),
  -- a removed room is kept, because old bookings still point at it
  active boolean not null default true,
  unique (hotel_id, id),
  unique (hotel_id, number),
  foreign key (hotel_id, room_type_id) references room_types (hotel_id, id)
);
create index rooms_type_idx on rooms (room_type_id);

create table guests (
  id uuid primary key default gen_random_uuid(),
  hotel_id uuid not null references hotels (id),
  name text not null check (name <> ''),
  phone text not null default '',
  email text not null default '',
  date_of_birth date,
  gender text not null default '',
  vip boolean not null default false,
  country text not null default '',
  state text not null default '',
  city text not null default '',
  zip text not null default '',
  address text not null default '',
  id_type text not null default '',
  id_number text not null default '',
  created_at timestamptz not null default now(),
  unique (hotel_id, id)
);
create index guests_name_idx on guests (hotel_id, lower(name));

create table guest_photos (
  guest_id uuid primary key,
  hotel_id uuid not null references hotels (id),
  mime text not null check (mime in ('image/jpeg', 'image/png', 'image/webp')),
  data bytea not null,
  uploaded_at timestamptz not null default now(),
  foreign key (hotel_id, guest_id) references guests (hotel_id, id) on delete cascade
);

create table bookings (
  id uuid primary key default gen_random_uuid(),
  hotel_id uuid not null references hotels (id),
  ref text not null,
  folio_no text not null,
  guest_id uuid not null,
  room_type_id uuid not null,
  room_id uuid,
  check_in date not null,
  check_out date not null,
  status text not null
    check (status in ('Unassigned', 'Assigned', 'Checked in', 'Checked out', 'Cancelled', 'No Show')),
  rate numeric(14, 2) not null check (rate >= 0),
  discount numeric(14, 2) not null default 0 check (discount >= 0),
  -- set at check-out: a guest who leaves early still pays the nights that were booked
  charged_nights int check (charged_nights > 0),
  pax int not null default 1 check (pax between 1 and 20),
  segment text not null default 'Walk-in',
  payment_mode text not null default 'Pay at Hotel',
  meal_plan text not null default 'CP',
  bill_to text not null default '',
  special_request text not null default '',
  complimentary boolean not null default false,
  booked_at timestamptz not null default now(),
  booked_by text not null,
  checked_in_at timestamptz,
  checked_out_at timestamptz,
  unique (hotel_id, id),
  unique (hotel_id, ref),
  foreign key (hotel_id, guest_id) references guests (hotel_id, id),
  foreign key (hotel_id, room_type_id) references room_types (hotel_id, id),
  foreign key (hotel_id, room_id) references rooms (hotel_id, id),
  check (check_out > check_in or (status = 'Checked out' and check_out = check_in)),
  check (status not in ('Assigned', 'Checked in', 'Checked out') or room_id is not null),
  -- one room can never be booked twice for the same night
  constraint bookings_no_overlap exclude using gist
    (room_id with =, daterange(check_in, check_out) with &&)
    where (status in ('Assigned', 'Checked in'))
);
-- and never has two guests checked in at once
create unique index bookings_one_guest_in_room on bookings (room_id) where (status = 'Checked in');
create index bookings_in_idx on bookings (hotel_id, check_in);
create index bookings_out_idx on bookings (hotel_id, check_out);
create index bookings_booked_idx on bookings (hotel_id, booked_at);
create index bookings_guest_idx on bookings (guest_id);

create table booking_guests (
  id uuid primary key default gen_random_uuid(),
  hotel_id uuid not null references hotels (id),
  booking_id uuid not null,
  name text not null check (name <> ''),
  id_number text not null default '',
  foreign key (hotel_id, booking_id) references bookings (hotel_id, id)
);
create index booking_guests_idx on booking_guests (booking_id);

create table booking_services (
  id uuid primary key default gen_random_uuid(),
  hotel_id uuid not null references hotels (id),
  booking_id uuid not null,
  service_date date not null,
  name text not null check (name <> ''),
  qty int not null check (qty > 0),
  amount numeric(14, 2) not null check (amount > 0),
  created_at timestamptz not null default now(),
  foreign key (hotel_id, booking_id) references bookings (hotel_id, id)
);
create index booking_services_idx on booking_services (booking_id);

-- booking_id is null for a deposit that does not belong to a booking
create table payments (
  id uuid primary key default gen_random_uuid(),
  hotel_id uuid not null references hotels (id),
  booking_id uuid,
  payer text not null default '',
  room_no int,
  receipt_no int not null,
  paid_at timestamptz not null default now(),
  type text not null check (type in ('Cash', 'Ebirr', 'Cbe')),
  amount numeric(14, 2) not null check (amount > 0),
  details text not null default '',
  comments text not null default '',
  created_by text not null,
  unique (hotel_id, receipt_no),
  foreign key (hotel_id, booking_id) references bookings (hotel_id, id)
);
create index payments_booking_idx on payments (booking_id);
create index payments_at_idx on payments (hotel_id, paid_at);

create table expenses (
  id uuid primary key default gen_random_uuid(),
  hotel_id uuid not null references hotels (id),
  category text not null,
  expense_date date not null,
  type text not null check (type in ('Cash', 'Ebirr', 'Cbe')),
  amount numeric(14, 2) not null check (amount > 0),
  invoice_no text not null default '',
  details text not null default '',
  created_at timestamptz not null default now(),
  created_by text not null
);
create index expenses_date_idx on expenses (hotel_id, expense_date);

create table maintenance (
  id uuid primary key default gen_random_uuid(),
  hotel_id uuid not null references hotels (id),
  room_id uuid not null,
  from_date date not null,
  to_date date not null,
  reason text not null default '',
  created_by text not null,
  foreign key (hotel_id, room_id) references rooms (hotel_id, id),
  check (to_date > from_date),
  constraint maintenance_no_overlap exclude using gist
    (room_id with =, daterange(from_date, to_date) with &&)
);

-- one row per booking with everything the screens and reports show.
-- security_invoker keeps row level security working through the view.
create view booking_rows with (security_invoker = true) as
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
join guests g on g.id = b.guest_id
join room_types t on t.id = b.room_type_id
left join rooms r on r.id = b.room_id
cross join lateral (select coalesce(b.charged_nights, greatest(1, b.check_out - b.check_in)) as nights) n
cross join lateral (select coalesce(sum(qty * amount), 0) as services from booking_services where booking_id = b.id) s
cross join lateral (select coalesce(sum(amount), 0) as paid from payments where booking_id = b.id) p;

do $$
declare t text;
begin
  foreach t in array array['hotel_counters', 'room_types', 'rooms', 'guests', 'guest_photos', 'bookings',
    'booking_guests', 'booking_services', 'payments', 'expenses', 'maintenance'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy own_hotel on %I to hotel_tenant using (hotel_id = current_hotel_id()) with check (hotel_id = current_hotel_id())', t);
  end loop;
end $$;

grant select, update on hotel_counters to hotel_tenant;
grant select, insert, update, delete on room_types, rooms, guests, guest_photos, booking_guests, booking_services, maintenance to hotel_tenant;
grant select, insert, update on bookings to hotel_tenant;
-- money that was recorded is never edited or removed
grant select, insert on payments, expenses to hotel_tenant;
grant select on booking_rows to hotel_tenant;
