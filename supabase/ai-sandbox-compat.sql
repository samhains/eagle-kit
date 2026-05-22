-- Compatibility layer for ai-sandbox's existing tools/find-similar.py.
-- Apply after supabase/schema.sql if you want the current ai-sandbox UI to
-- query eagle-kit tables without changing the UI first.

create or replace view public.eagle_images as
select
  eagle_id,
  name as title,
  ai_description as caption,
  all_tags as tags,
  folders,
  file_path as image_url,
  thumbnail_path,
  width,
  height,
  size_bytes as file_size,
  'eagle-kit'::text as library_source,
  raw_metadata
from public.eagle_assets;

create or replace function public.search_images_by_image_embedding(
  query_embedding vector(1408),
  match_limit integer default 12,
  folder_filter text default null,
  similarity_threshold double precision default 0.0,
  excluded_ids text[] default '{}'
)
returns table (
  eagle_id text,
  title text,
  caption text,
  tags text[],
  folders text[],
  image_url text,
  width integer,
  height integer,
  file_size bigint,
  similarity_score double precision
)
language sql
stable
as $$
  select
    a.eagle_id,
    a.name as title,
    a.ai_description as caption,
    a.all_tags as tags,
    a.folders,
    coalesce(a.file_path, a.thumbnail_path) as image_url,
    a.width,
    a.height,
    a.size_bytes as file_size,
    1 - (e.embedding <=> query_embedding) as similarity_score
  from public.eagle_asset_embeddings e
  join public.eagle_assets a on a.eagle_id = e.eagle_id
  where e.embedding_type = 'image'
    and (folder_filter is null or folder_filter = any(a.folders))
    and not (a.eagle_id = any(excluded_ids))
    and (1 - (e.embedding <=> query_embedding)) >= similarity_threshold
  order by e.embedding <=> query_embedding
  limit match_limit;
$$;
