-- The parts of Supabase that backend/schema.sql relies on, recreated so the
-- schema can be tested in a plain Postgres (PGlite) without a Supabase account.

-- Supabase's two API roles: visitors (anon) and signed-in users (authenticated).
create role anon nologin;
create role authenticated nologin;

-- Supabase Auth: a users table and auth.uid(), the signed-in user's id.
-- The tests set the id with: select set_config('request.jwt.claim.sub', '<uuid>', false)
create schema auth;
create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

-- Supabase's default privileges: the API roles get table access, and
-- row-level security decides what they can actually do.
grant usage on schema public, auth to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on functions to anon, authenticated;
