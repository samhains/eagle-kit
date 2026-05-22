-- Eagle Kit metadata mirror for Supabase.
-- Run this in the Supabase SQL editor before using `eagle-kit sync`.

create extension if not exists pg_trgm;
create extension if not exists pgcrypto;
create extension if not exists vector;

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

create table if not exists public.eagle_metadata_taxonomies (
  version text primary key,
  taxonomy jsonb not null,
  active boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.eagle_metadata_audits (
  id uuid primary key default gen_random_uuid(),
  taxonomy_version text references public.eagle_metadata_taxonomies(version) on delete set null,
  total_assets integer not null default 0,
  average_score integer not null default 0,
  summary jsonb not null default '{}'::jsonb,
  report jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.eagle_asset_embeddings (
  eagle_id text not null references public.eagle_assets(eagle_id) on delete cascade,
  embedding_model text not null,
  embedding_type text not null check (embedding_type in ('image')),
  embedding vector(1408) not null,
  source text not null default 'eagle-kit',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (eagle_id, embedding_model, embedding_type)
);

create index if not exists eagle_assets_name_trgm_idx on public.eagle_assets using gin (name gin_trgm_ops);
create index if not exists eagle_assets_eagle_tags_idx on public.eagle_assets using gin (eagle_tags);
create index if not exists eagle_assets_generated_tags_idx on public.eagle_assets using gin (generated_tags);
create index if not exists eagle_assets_all_tags_idx on public.eagle_assets using gin (all_tags);
create index if not exists eagle_assets_facets_idx on public.eagle_assets using gin (facets);
create index if not exists eagle_assets_search_text_idx on public.eagle_assets using gin (search_text);
create index if not exists eagle_metadata_proposals_eagle_id_idx on public.eagle_metadata_proposals (eagle_id);
create index if not exists eagle_metadata_proposals_run_id_idx on public.eagle_metadata_proposals (run_id);
create index if not exists eagle_asset_embeddings_image_idx
  on public.eagle_asset_embeddings using ivfflat (embedding vector_cosine_ops)
  with (lists = 100)
  where embedding_type = 'image';

create or replace function public.search_eagle_assets_by_image_embedding(
  query_embedding vector(1408),
  match_limit integer default 12,
  similarity_threshold double precision default 0.0,
  excluded_ids text[] default '{}'
)
returns table (
  eagle_id text,
  name text,
  thumbnail_path text,
  file_path text,
  all_tags text[],
  facets jsonb,
  similarity double precision
)
language sql
stable
as $$
  select
    a.eagle_id,
    a.name,
    a.thumbnail_path,
    a.file_path,
    a.all_tags,
    a.facets,
    1 - (e.embedding <=> query_embedding) as similarity
  from public.eagle_asset_embeddings e
  join public.eagle_assets a on a.eagle_id = e.eagle_id
  where e.embedding_type = 'image'
    and not (a.eagle_id = any(excluded_ids))
    and (1 - (e.embedding <=> query_embedding)) >= similarity_threshold
  order by e.embedding <=> query_embedding
  limit match_limit;
$$;
