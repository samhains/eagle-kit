-- Eagle Kit metadata mirror for Supabase.
-- Run this in the Supabase SQL editor before using `eagle-kit sync`.

create extension if not exists pg_trgm;
create extension if not exists pgcrypto;

create table if not exists public.eagle_libraries (
  library_id text primary key,
  name text,
  path text,
  raw_metadata jsonb not null default '{}'::jsonb,
  synced_at timestamptz not null default now()
);

create table if not exists public.eagle_assets (
  eagle_id text primary key,
  library_id text references public.eagle_libraries(library_id) on delete set null,
  name text,
  extension text,
  file_path text,
  thumbnail_path text,
  source_url text,
  width integer,
  height integer,
  size_bytes bigint,
  rating integer,
  folders text[] not null default '{}',
  eagle_tags text[] not null default '{}',
  generated_tags text[] not null default '{}',
  all_tags text[] not null default '{}',
  annotation text,
  ai_description text,
  facets jsonb not null default '{}'::jsonb,
  raw_metadata jsonb not null default '{}'::jsonb,
  is_deleted boolean not null default false,
  eagle_created_at timestamptz,
  eagle_updated_at timestamptz,
  synced_at timestamptz not null default now(),
  search_text tsvector generated always as (
    to_tsvector(
      'english',
      coalesce(name, '') || ' ' ||
      coalesce(annotation, '') || ' ' ||
      coalesce(ai_description, '') || ' ' ||
      array_to_string(eagle_tags || generated_tags || folders, ' ')
    )
  ) stored
);

create table if not exists public.eagle_enrichment_runs (
  id uuid primary key default gen_random_uuid(),
  run_type text not null default 'metadata',
  model text,
  source text not null,
  query text,
  apply_to_eagle boolean not null default false,
  apply_to_supabase boolean not null default false,
  status text not null default 'running',
  item_count integer not null default 0,
  success_count integer not null default 0,
  error_count integer not null default 0,
  options jsonb not null default '{}'::jsonb,
  started_at timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists public.eagle_metadata_proposals (
  id uuid primary key default gen_random_uuid(),
  run_id uuid references public.eagle_enrichment_runs(id) on delete cascade,
  eagle_id text references public.eagle_assets(eagle_id) on delete cascade,
  model text,
  description text,
  proposed_tags text[] not null default '{}',
  facets jsonb not null default '{}'::jsonb,
  confidence numeric,
  review_needed boolean not null default true,
  applied_to_eagle boolean not null default false,
  applied_to_supabase boolean not null default false,
  error text,
  model_response jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists eagle_assets_name_trgm_idx on public.eagle_assets using gin (name gin_trgm_ops);
create index if not exists eagle_assets_eagle_tags_idx on public.eagle_assets using gin (eagle_tags);
create index if not exists eagle_assets_generated_tags_idx on public.eagle_assets using gin (generated_tags);
create index if not exists eagle_assets_all_tags_idx on public.eagle_assets using gin (all_tags);
create index if not exists eagle_assets_facets_idx on public.eagle_assets using gin (facets);
create index if not exists eagle_assets_search_text_idx on public.eagle_assets using gin (search_text);
create index if not exists eagle_metadata_proposals_eagle_id_idx on public.eagle_metadata_proposals (eagle_id);
create index if not exists eagle_metadata_proposals_run_id_idx on public.eagle_metadata_proposals (run_id);
