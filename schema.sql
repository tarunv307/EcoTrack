-- ═══════════════════════════════════════════════════════════
-- ECOTRACK — Supabase Database Schema
-- Run this entire file in your Supabase SQL Editor
-- Project → SQL Editor → New Query → Paste → Run
-- ═══════════════════════════════════════════════════════════

-- ─── EXTENSIONS ─────────────────────────────────────────────
create extension if not exists "uuid-ossp";

-- ─── PROFILES ───────────────────────────────────────────────
-- Stores user profile data linked to Supabase Auth users
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  name        text          not null default '',
  age         int,
  weight_kg   numeric(5,1),
  height_cm   numeric(5,1),
  city        text,
  goals       text[]        default '{}',
  eco_points  int           not null default 0,
  eco_coins   int           not null default 0,
  streak      int           not null default 0,
  last_login  date,
  created_at  timestamptz   not null default now(),
  updated_at  timestamptz   not null default now()
);

-- ─── DAILY LOGS ─────────────────────────────────────────────
-- One row per user per day — stores carbon breakdown
create table if not exists public.daily_logs (
  id                  uuid primary key default uuid_generate_v4(),
  user_id             uuid not null references public.profiles(id) on delete cascade,
  log_date            date not null,
  food_co2            numeric(8,4) not null default 0,
  energy_co2          numeric(8,4) not null default 0,
  travel_co2          numeric(8,4) not null default 0,
  total_co2           numeric(8,4) not null default 0,
  points_earned       int          not null default 0,
  food_breakdown      jsonb        not null default '{}',
  energy_breakdown    jsonb        not null default '{}',
  travel_breakdown    jsonb        not null default '{}',
  created_at          timestamptz  not null default now(),
  updated_at          timestamptz  not null default now(),
  unique (user_id, log_date)
);

-- ─── DAILY TASKS ────────────────────────────────────────────
-- Tracks which tasks the user completed on each day
create table if not exists public.daily_tasks (
  id          uuid primary key default uuid_generate_v4(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  task_date   date not null,
  task_id     text not null,
  completed   boolean not null default false,
  completed_at timestamptz,
  created_at  timestamptz not null default now(),
  unique (user_id, task_date, task_id)
);

-- ═══════════════════════════════════════════════════════════
-- ROW LEVEL SECURITY (RLS)
-- Users can only read/write their own data
-- ═══════════════════════════════════════════════════════════

-- PROFILES
alter table public.profiles enable row level security;

create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id);

create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

-- DAILY LOGS
alter table public.daily_logs enable row level security;

create policy "Users can view own logs"
  on public.daily_logs for select
  using (auth.uid() = user_id);

create policy "Users can insert own logs"
  on public.daily_logs for insert
  with check (auth.uid() = user_id);

create policy "Users can update own logs"
  on public.daily_logs for update
  using (auth.uid() = user_id);

-- DAILY TASKS
alter table public.daily_tasks enable row level security;

create policy "Users can view own tasks"
  on public.daily_tasks for select
  using (auth.uid() = user_id);

create policy "Users can insert own tasks"
  on public.daily_tasks for insert
  with check (auth.uid() = user_id);

create policy "Users can update own tasks"
  on public.daily_tasks for update
  using (auth.uid() = user_id);

-- ═══════════════════════════════════════════════════════════
-- AUTO-CREATE PROFILE ON SIGNUP
-- Trigger: whenever a new auth.user is created, create profile row
-- ═══════════════════════════════════════════════════════════
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, name, eco_points, eco_coins, streak)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'name', 'EcoTracker'),
    0, 10, 1
  );
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ═══════════════════════════════════════════════════════════
-- UPDATED_AT AUTO-STAMP
-- ═══════════════════════════════════════════════════════════
create or replace function public.set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger set_profiles_updated_at
  before update on public.profiles
  for each row execute procedure public.set_updated_at();

create trigger set_logs_updated_at
  before update on public.daily_logs
  for each row execute procedure public.set_updated_at();
