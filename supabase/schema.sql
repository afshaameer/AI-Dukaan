-- AI Dukaan starter schema. Run in Supabase SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  role text not null default 'user' check (role in ('user','admin')),
  created_at timestamptz not null default now()
);

create table if not exists public.tools (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  company text not null,
  category text not null,
  description text not null,
  features text[] not null default '{}',
  limitations text[] not null default '{}',
  pricing_model text not null check (pricing_model in ('Free','Freemium','Paid')),
  starting_price numeric,
  currency text not null default 'USD',
  official_url text not null,
  pricing_url text,
  pricing_notes text,
  pricing_status text not null default 'unverified' check (pricing_status in ('unverified','verified','needs_review')),
  pricing_verified_at timestamptz,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.favorites (
  user_id uuid not null references auth.users(id) on delete cascade,
  tool_id uuid not null references public.tools(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, tool_id)
);

create table if not exists public.contact_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  name text not null,
  email text not null,
  topic text not null,
  message text not null,
  status text not null default 'new' check (status in ('new','in_progress','closed')),
  created_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean language sql stable security definer
set search_path = public
as $$
  select exists(select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

alter table public.profiles enable row level security;
alter table public.tools enable row level security;
alter table public.favorites enable row level security;
alter table public.contact_submissions enable row level security;

create policy "Profiles readable by owner or admin" on public.profiles
for select to authenticated using (id = auth.uid() or public.is_admin());
create policy "Users create own profile" on public.profiles
for insert to authenticated with check (id = auth.uid());
-- Profile role changes are intentionally not exposed to normal users.
-- Promote administrators manually in the SQL Editor (see README).

create policy "Published tools are public" on public.tools
for select to anon, authenticated using (is_published = true or public.is_admin());
create policy "Admins insert tools" on public.tools
for insert to authenticated with check (public.is_admin());
create policy "Admins update tools" on public.tools
for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "Admins delete tools" on public.tools
for delete to authenticated using (public.is_admin());

create policy "Users read own favorites" on public.favorites
for select to authenticated using (user_id = auth.uid());
create policy "Users add own favorites" on public.favorites
for insert to authenticated with check (user_id = auth.uid());
create policy "Users remove own favorites" on public.favorites
for delete to authenticated using (user_id = auth.uid());

create policy "Anyone can submit contact form" on public.contact_submissions
for insert to anon, authenticated with check (true);
create policy "Admins read contact submissions" on public.contact_submissions
for select to authenticated using (public.is_admin());
create policy "Admins update contact submissions" on public.contact_submissions
for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- Create a profile row automatically when a new account is registered.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles(id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name',''));
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

-- IMPORTANT: After creating your own account, promote that account to admin
-- by running this once in SQL Editor with your exact account email:
-- update public.profiles set role='admin'
-- where id=(select id from auth.users where email='YOUR_EMAIL_ADDRESS');
