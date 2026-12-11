-- =====================================================================
-- Roomiz backend schema (prototype) for Supabase / Postgres
--
-- Run this once in your Supabase project: Dashboard -> SQL Editor ->
-- New query -> paste this whole file -> Run. It is safe to re-run.
--
-- Access model (enforced by the database with row-level security, so it
-- holds even though the website's code is public):
--   * Website visitors (the public "anon" key) can only ADD rows to
--     signups, profiles, intro_requests and package_interest.
--     They can never read, change or delete anything.
--   * Staff (Supabase Auth users listed in public.staff) can read and
--     update everything, including the internal outside-candidate tables.
--   * Outside candidates ("Found elsewhere") are staff-only. The public
--     site never reads them.
-- =====================================================================


-- ---------- Staff ----------------------------------------------------
-- Add a staff member: create the user under Authentication -> Users,
-- then run:  insert into public.staff (user_id) select id from auth.users where email = 'teammate@example.com';
create table if not exists public.staff (
  user_id  uuid primary key references auth.users (id) on delete cascade,
  role     text not null default 'staff' check (role in ('staff', 'admin')),
  added_at timestamptz not null default now()
);

create or replace function public.is_staff()
returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.staff where user_id = auth.uid()) $$;

revoke all on function public.is_staff() from public;
grant execute on function public.is_staff() to anon, authenticated;

-- Keeps updated_at current on tables that have one.
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

-- ---------- Customer-facing tables (public can insert only) ----------
-- client_id is a random id the browser makes and keeps, so one visitor's
-- signup, profile, requests and interest can be tied together without
-- accounts. It is not a secret and proves nothing about identity.

create table if not exists public.signups (
  id            uuid primary key default gen_random_uuid(),
  client_id     uuid not null,
  full_name     text not null check (char_length(full_name) between 1 and 100),
  email         text not null check (char_length(email) <= 254 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  school        text check (char_length(school) <= 100),
  move_in_term  text check (char_length(move_in_term) <= 40),
  interested_in text check (interested_in in ('match', 'match_movein', 'unsure')),
  consent       boolean not null check (consent),
  consent_text  text not null check (char_length(consent_text) <= 500),
  status        text not null default 'new' check (status in ('new', 'contacted', 'customer', 'not_interested')),
  staff_notes   text check (char_length(staff_notes) <= 2000),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists public.profiles (
  id         uuid primary key default gen_random_uuid(),
  client_id  uuid not null,
  housing    text not null check (housing in ('dorm', 'apartment')),
  sleep      text not null check (sleep in ('early', 'standard', 'late')),
  clean      smallint not null check (clean between 1 and 5),
  noise      smallint not null check (noise between 1 and 5),
  study      text not null check (study in ('room', 'flexible', 'outside')),
  guests     text not null check (guests in ('rarely', 'sometimes', 'often')),
  budget     integer check (budget between 0 and 10000),
  priorities text[] not null default '{}'
             check (cardinality(priorities) <= 3
                    and priorities <@ array['sleep', 'clean', 'noise', 'study', 'guests']),
  created_at timestamptz not null default now()
);

create table if not exists public.intro_requests (
  id            uuid primary key default gen_random_uuid(),
  client_id     uuid not null,
  candidate_ref text not null check (char_length(candidate_ref) between 1 and 64),
  candidate_name text check (char_length(candidate_name) <= 100),
  status        text not null default 'pending' check (status in ('pending', 'reviewed', 'introduced', 'declined')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists public.package_interest (
  id         uuid primary key default gen_random_uuid(),
  client_id  uuid not null,
  package    text not null check (char_length(package) between 1 and 100),
  status     text not null default 'new' check (status in ('new', 'contacted', 'paid', 'declined')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- Internal tables (staff only) -----------------------------
-- Same rules as the demo: store only what was posted publicly or given
-- to us directly (info_basis), no phone numbers, emails or photos.

create table if not exists public.outside_candidates (
  id             uuid primary key default gen_random_uuid(),
  handle         text not null check (char_length(handle) between 1 and 100),
  source         text not null check (char_length(source) between 1 and 60),
  link           text check (char_length(link) <= 500 and link ~* '^https?://'),
  school         text check (char_length(school) <= 100),
  move_in        date,
  budget         integer check (budget between 0 and 10000),
  housing        text check (housing in ('dorm', 'apartment', 'either')),
  location_pref  text check (char_length(location_pref) <= 200),
  sleep          text check (sleep in ('early', 'standard', 'late')),
  clean          smallint check (clean between 1 and 5),
  noise          smallint check (noise between 1 and 5),
  study          text check (study in ('room', 'flexible', 'outside')),
  guests         text check (guests in ('rarely', 'sometimes', 'often')),
  notes          text check (char_length(notes) <= 2000),
  info_basis     text not null check (info_basis in ('public', 'given')),
  contact_status text not null default 'not_contacted'
                 check (contact_status in ('not_contacted', 'reached_out', 'responded', 'joined', 'not_interested')),
  found_on       date not null default current_date,
  linked_signup  uuid references public.signups (id) on delete set null,
  created_by     uuid default auth.uid() references auth.users (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- Students who want to connect with an outside candidate. Staff-only for
-- now: letting students add these themselves needs student logins and a
-- cleaned-up public view of outside candidates (see backend/README.md).
create table if not exists public.outside_interest (
  id           uuid primary key default gen_random_uuid(),
  candidate_id uuid not null references public.outside_candidates (id) on delete cascade,
  client_id    uuid not null,
  status       text not null default 'waiting' check (status in ('waiting', 'matched', 'withdrawn')),
  created_at   timestamptz not null default now(),
  unique (candidate_id, client_id)
);

-- ---------- Indexes and triggers -------------------------------------
create index if not exists signups_created_idx          on public.signups (created_at desc);
create index if not exists profiles_client_idx          on public.profiles (client_id);
create index if not exists intro_requests_client_idx    on public.intro_requests (client_id);
create index if not exists package_interest_client_idx  on public.package_interest (client_id);
create index if not exists outside_interest_cand_idx    on public.outside_interest (candidate_id);

drop trigger if exists signups_touch on public.signups;
create trigger signups_touch before update on public.signups for each row execute function public.touch_updated_at();
drop trigger if exists intro_requests_touch on public.intro_requests;
create trigger intro_requests_touch before update on public.intro_requests for each row execute function public.touch_updated_at();
drop trigger if exists package_interest_touch on public.package_interest;
create trigger package_interest_touch before update on public.package_interest for each row execute function public.touch_updated_at();
drop trigger if exists outside_candidates_touch on public.outside_candidates;
create trigger outside_candidates_touch before update on public.outside_candidates for each row execute function public.touch_updated_at();

-- ---------- Row-level security ---------------------------------------
alter table public.staff              enable row level security;
alter table public.signups            enable row level security;
alter table public.profiles           enable row level security;
alter table public.intro_requests     enable row level security;
alter table public.package_interest   enable row level security;
alter table public.outside_candidates enable row level security;
alter table public.outside_interest   enable row level security;

-- Staff can see the staff list; adding staff is done in the SQL editor only.
drop policy if exists staff_read on public.staff;
create policy staff_read on public.staff for select to authenticated using (public.is_staff());

-- Public inserts: only new rows in their starting status.
drop policy if exists signups_public_insert on public.signups;
create policy signups_public_insert on public.signups for insert to anon, authenticated
  with check (status = 'new' and staff_notes is null);
drop policy if exists profiles_public_insert on public.profiles;
create policy profiles_public_insert on public.profiles for insert to anon, authenticated
  with check (true);
drop policy if exists intro_requests_public_insert on public.intro_requests;
create policy intro_requests_public_insert on public.intro_requests for insert to anon, authenticated
  with check (status = 'pending');
drop policy if exists package_interest_public_insert on public.package_interest;
create policy package_interest_public_insert on public.package_interest for insert to anon, authenticated
  with check (status = 'new');

-- Staff: full access to every table except staff itself.
do $$
declare t text;
begin
  foreach t in array array['signups', 'profiles', 'intro_requests', 'package_interest',
                           'outside_candidates', 'outside_interest']
  loop
    execute format('drop policy if exists %I on public.%I', t || '_staff_all', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.is_staff()) with check (public.is_staff())',
                   t || '_staff_all', t);
  end loop;
end $$;

-- Visitors never need to read, update or delete. Table-level grants make
-- that a second wall behind the policies above.
revoke select, update, delete on public.signups, public.profiles, public.intro_requests,
  public.package_interest from anon;
revoke all on public.staff, public.outside_candidates, public.outside_interest from anon;
grant insert on public.signups, public.profiles, public.intro_requests, public.package_interest to anon;
