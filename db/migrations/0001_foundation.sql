-- Foundation: hotels, roles, usernames, sessions and the activity log.
--
-- Every hotel's data is protected twice. The app always filters by hotel, and PostgreSQL
-- enforces it with row level security: hotel queries run as the role "hotel_tenant"
-- (see src/server/tenant.ts), which can only see rows of the hotel in app.hotel_id.

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'hotel_tenant') then
    create role hotel_tenant nologin;
  end if;
end $$;
grant hotel_tenant to current_user;

grant usage on schema public to hotel_tenant;

create function current_hotel_id() returns uuid
  language sql stable
  as $$ select nullif(current_setting('app.hotel_id', true), '')::uuid $$;

create table hotels (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (name <> ''),
  city text not null default '',
  phone text not null default '',
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  time_zone text not null default 'Africa/Addis_Ababa',
  status text not null default 'Active' check (status in ('Active', 'Suspended')),
  created_at timestamptz not null default now()
);

create table roles (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name <> ''),
  description text not null default '',
  permissions jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create unique index roles_name_key on roles (lower(name));

create table users (
  id uuid primary key default gen_random_uuid(),
  hotel_id uuid references hotels (id),
  role_id uuid references roles (id) on delete restrict,
  is_superadmin boolean not null default false,
  name text not null check (name <> ''),
  username text not null unique check (username ~ '^[a-z0-9._-]{3,40}$'),
  phone text not null default '',
  password_hash text not null,
  status text not null default 'Active' check (status in ('Active', 'Disabled')),
  created_at timestamptz not null default now(),
  -- a superadmin belongs to no hotel; everyone else has exactly one hotel and one role
  check (is_superadmin = (hotel_id is null) and is_superadmin = (role_id is null))
);
create index users_hotel_idx on users (hotel_id);
create index users_role_idx on users (role_id);

create table sessions (
  token_hash text primary key,
  user_id uuid not null references users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index sessions_user_idx on sessions (user_id);

create table login_failures (
  id bigint generated always as identity primary key,
  username text not null,
  at timestamptz not null default now()
);
create index login_failures_idx on login_failures (username, at);

-- hotel_id is null for what the superadmin does outside a hotel
create table activity_logs (
  id bigint generated always as identity primary key,
  hotel_id uuid references hotels (id),
  at timestamptz not null default now(),
  action text not null,
  details text not null default '',
  changed_by text not null,
  booking_id uuid,
  booking_ref text not null default '',
  guest_name text not null default '',
  folio_no text not null default '',
  room_no int
);
create index activity_logs_hotel_idx on activity_logs (hotel_id, at desc);
create index activity_logs_booking_idx on activity_logs (booking_id) where booking_id is not null;

create function forbid_change() returns trigger language plpgsql as $$
begin
  raise exception 'the activity log cannot be changed';
end $$;
create trigger activity_logs_append_only before update or delete on activity_logs
  for each row execute function forbid_change();

alter table hotels enable row level security;
alter table users enable row level security;
alter table activity_logs enable row level security;
alter table sessions enable row level security;
alter table login_failures enable row level security;

create policy own_hotel on hotels for select to hotel_tenant using (id = current_hotel_id());
create policy own_hotel on users for select to hotel_tenant using (hotel_id = current_hotel_id());
create policy own_hotel on activity_logs to hotel_tenant
  using (hotel_id = current_hotel_id()) with check (hotel_id = current_hotel_id());

grant select on hotels, roles to hotel_tenant;
-- not password_hash
grant select (id, hotel_id, role_id, name, username, phone, status) on users to hotel_tenant;
grant select, insert on activity_logs to hotel_tenant;

insert into roles (name, description, permissions) values
  ('Hotel Admin', 'Runs the hotel', '{"Dashboard":["view"],"Stay View":["view"],"Rooms View":["view"],"Reservation":["view","add","edit","del"],"Payments":["view","add"],"Guests":["view","edit"],"Reports":["view"],"Expenses":["view","add"],"Logs":["view"],"Staff":["view"],"Room Types":["view","add","edit","del"],"Analytics":["view"]}'),
  ('Manager', 'Sees everything, cannot add Room Types', '{"Dashboard":["view"],"Stay View":["view"],"Rooms View":["view"],"Reservation":["view","add","edit","del"],"Payments":["view","add"],"Guests":["view","edit"],"Reports":["view"],"Expenses":["view","add"],"Logs":["view"],"Staff":["view"],"Room Types":["view","edit"],"Analytics":["view"]}'),
  ('Reception', 'Front desk: bookings, guests, payments', '{"Dashboard":["view"],"Stay View":["view"],"Rooms View":["view"],"Reservation":["view","add","edit"],"Payments":["view","add"],"Guests":["view","edit"]}'),
  ('Accountant', 'Money, reports and expenses', '{"Dashboard":["view"],"Payments":["view","add"],"Reports":["view"],"Expenses":["view","add"],"Analytics":["view"]}');
