export const METADATA_SCHEMA_SQL = `
create extension if not exists pgcrypto;

create table if not exists public.eagle_items (
  eagle_id text primary key,
  name text,
  ext text,
  size bigint,
  btime bigint,
  mtime bigint,
  modification_time bigint,
  width integer,
  height integer,
  url text,
  annotation text,
  tags text[] not null default '{}',
  folders text[] not null default '{}',
  is_deleted boolean not null default false,
  raw jsonb not null default '{}'::jsonb,
  synced_at timestamptz not null default now()
);

alter table public.eagle_items enable row level security;

create index if not exists eagle_items_ext_idx
  on public.eagle_items (ext);

create index if not exists eagle_items_is_deleted_idx
  on public.eagle_items (is_deleted);

create index if not exists eagle_items_folders_idx
  on public.eagle_items using gin (folders);

create index if not exists eagle_items_tags_idx
  on public.eagle_items using gin (tags);

create index if not exists eagle_items_raw_idx
  on public.eagle_items using gin (raw);

create table if not exists public.eagle_taxonomies (
  slug text not null,
  version text not null,
  taxonomy jsonb not null,
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (slug, version)
);

alter table public.eagle_taxonomies enable row level security;

create table if not exists public.eagle_metadata_snapshots (
  id uuid primary key default gen_random_uuid(),
  snapshot_type text not null default 'baseline',
  source text not null default 'supabase:eagle_items',
  taxonomy_slug text,
  taxonomy_version text,
  item_count integer not null default 0,
  artifact_path text,
  summary jsonb not null default '{}'::jsonb,
  snapshot jsonb not null default '{}'::jsonb,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.eagle_metadata_snapshots enable row level security;

create index if not exists eagle_metadata_snapshots_created_at_idx
  on public.eagle_metadata_snapshots (created_at desc);

create index if not exists eagle_metadata_snapshots_summary_idx
  on public.eagle_metadata_snapshots using gin (summary);

create table if not exists public.eagle_metadata_audits (
  id uuid primary key default gen_random_uuid(),
  snapshot_id uuid references public.eagle_metadata_snapshots (id) on delete set null,
  taxonomy_slug text,
  taxonomy_version text,
  artifact_path text,
  summary jsonb not null default '{}'::jsonb,
  weak_items jsonb not null default '[]'::jsonb,
  report jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.eagle_metadata_audits enable row level security;

create index if not exists eagle_metadata_audits_created_at_idx
  on public.eagle_metadata_audits (created_at desc);

create index if not exists eagle_metadata_audits_summary_idx
  on public.eagle_metadata_audits using gin (summary);

create table if not exists public.eagle_metadata_audit_items (
  audit_id uuid not null references public.eagle_metadata_audits (id) on delete cascade,
  eagle_id text not null,
  name text,
  score integer not null,
  issues text[] not null default '{}',
  missing_facets text[] not null default '{}',
  tag_count integer not null default 0,
  annotation_present boolean not null default false,
  current_tags text[] not null default '{}',
  tag_classifications jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  primary key (audit_id, eagle_id)
);

alter table public.eagle_metadata_audit_items enable row level security;

create index if not exists eagle_metadata_audit_items_eagle_id_idx
  on public.eagle_metadata_audit_items (eagle_id);

create index if not exists eagle_metadata_audit_items_score_idx
  on public.eagle_metadata_audit_items (audit_id, score asc);

create index if not exists eagle_metadata_audit_items_issues_idx
  on public.eagle_metadata_audit_items using gin (issues);

create table if not exists public.eagle_ai_proposal_runs (
  id uuid primary key default gen_random_uuid(),
  audit_id uuid references public.eagle_metadata_audits (id) on delete set null,
  taxonomy_slug text,
  taxonomy_version text,
  provider text not null,
  model text not null,
  prompt_version text not null,
  status text not null default 'pending',
  selection jsonb not null default '{}'::jsonb,
  summary jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint eagle_ai_proposal_runs_status_check
    check (status in ('pending', 'running', 'completed', 'failed', 'cancelled'))
);

alter table public.eagle_ai_proposal_runs enable row level security;

create index if not exists eagle_ai_proposal_runs_created_at_idx
  on public.eagle_ai_proposal_runs (created_at desc);

create index if not exists eagle_ai_proposal_runs_status_idx
  on public.eagle_ai_proposal_runs (status);

create table if not exists public.eagle_ai_proposals (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.eagle_ai_proposal_runs (id) on delete cascade,
  eagle_id text not null,
  current_tags text[] not null default '{}',
  proposed_tags text[] not null default '{}',
  safe_auto_tags text[] not null default '{}',
  review_tags text[] not null default '{}',
  facets jsonb not null default '{}'::jsonb,
  description text,
  annotation_suggestion text,
  cleanup_suggestions jsonb not null default '[]'::jsonb,
  confidence numeric not null default 0,
  review_needed boolean not null default true,
  status text not null default 'pending',
  raw_response jsonb not null default '{}'::jsonb,
  normalized_response jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewer_note text,
  constraint eagle_ai_proposals_confidence_check
    check (confidence >= 0 and confidence <= 1),
  constraint eagle_ai_proposals_status_check
    check (status in ('pending', 'approved', 'rejected', 'edited', 'applied', 'failed'))
);

alter table public.eagle_ai_proposals enable row level security;

create index if not exists eagle_ai_proposals_run_id_idx
  on public.eagle_ai_proposals (run_id);

create index if not exists eagle_ai_proposals_eagle_id_idx
  on public.eagle_ai_proposals (eagle_id);

create index if not exists eagle_ai_proposals_status_idx
  on public.eagle_ai_proposals (status);

create index if not exists eagle_ai_proposals_proposed_tags_idx
  on public.eagle_ai_proposals using gin (proposed_tags);

create index if not exists eagle_ai_proposals_facets_idx
  on public.eagle_ai_proposals using gin (facets);

create table if not exists public.eagle_ai_proposal_tags (
  id uuid primary key default gen_random_uuid(),
  proposal_id uuid not null references public.eagle_ai_proposals (id) on delete cascade,
  eagle_id text not null,
  tag text not null,
  facet text,
  tag_role text not null,
  confidence numeric not null default 0,
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  constraint eagle_ai_proposal_tags_confidence_check
    check (confidence >= 0 and confidence <= 1),
  constraint eagle_ai_proposal_tags_role_check
    check (tag_role in ('safe_auto', 'review')),
  constraint eagle_ai_proposal_tags_status_check
    check (status in ('pending', 'approved', 'rejected', 'edited', 'applied', 'failed')),
  constraint eagle_ai_proposal_tags_unique
    unique (proposal_id, tag, tag_role)
);

alter table public.eagle_ai_proposal_tags enable row level security;

create index if not exists eagle_ai_proposal_tags_proposal_id_idx
  on public.eagle_ai_proposal_tags (proposal_id);

create index if not exists eagle_ai_proposal_tags_eagle_id_idx
  on public.eagle_ai_proposal_tags (eagle_id);

create index if not exists eagle_ai_proposal_tags_tag_idx
  on public.eagle_ai_proposal_tags (tag);

create index if not exists eagle_ai_proposal_tags_facet_idx
  on public.eagle_ai_proposal_tags (facet);

create index if not exists eagle_ai_proposal_tags_role_idx
  on public.eagle_ai_proposal_tags (tag_role);

create table if not exists public.eagle_apply_logs (
  id uuid primary key default gen_random_uuid(),
  proposal_id uuid references public.eagle_ai_proposals (id) on delete set null,
  eagle_id text not null,
  action text not null,
  before_tags text[] not null default '{}',
  after_tags text[] not null default '{}',
  applied_tags text[] not null default '{}',
  removed_tags text[] not null default '{}',
  skipped_tags text[] not null default '{}',
  eagle_response jsonb not null default '{}'::jsonb,
  verification jsonb not null default '{}'::jsonb,
  applied_at timestamptz not null default now(),
  verified_at timestamptz,
  constraint eagle_apply_logs_action_check
    check (action in ('add_tags', 'cleanup_tags', 'update_annotation', 'mixed', 'dry_run', 'skipped_already_present'))
);

alter table public.eagle_apply_logs enable row level security;

create index if not exists eagle_apply_logs_eagle_id_idx
  on public.eagle_apply_logs (eagle_id);

create index if not exists eagle_apply_logs_applied_at_idx
  on public.eagle_apply_logs (applied_at desc);

create or replace view public.eagle_item_facets
with (security_invoker = true)
as
select
  tags.eagle_id,
  tags.facet,
  tags.tag,
  tags.tag_role,
  proposals.status as proposal_status,
  tags.confidence,
  proposals.reviewed_at,
  tags.created_at
from public.eagle_ai_proposal_tags tags
join public.eagle_ai_proposals proposals on proposals.id = tags.proposal_id
where tags.facet is not null
  and proposals.status in ('approved', 'edited', 'applied');

create or replace view public.eagle_item_search
with (security_invoker = true)
as
select
  items.eagle_id,
  items.name,
  items.ext,
  items.width,
  items.height,
  items.url,
  items.annotation,
  items.tags as eagle_tags,
  items.folders,
  coalesce(enrichment.safe_tags, '{}'::text[]) as safe_tags,
  coalesce(enrichment.review_tags, '{}'::text[]) as review_tags,
  coalesce(enrichment.enriched_tags, '{}'::text[]) as enriched_tags,
  coalesce(enrichment.descriptions, '') as enriched_description,
  concat_ws(
    ' ',
    items.name,
    items.annotation,
    array_to_string(items.tags, ' '),
    array_to_string(items.folders, ' '),
    array_to_string(coalesce(enrichment.safe_tags, '{}'::text[]), ' '),
    array_to_string(coalesce(enrichment.review_tags, '{}'::text[]), ' '),
    array_to_string(coalesce(enrichment.enriched_tags, '{}'::text[]), ' '),
    coalesce(enrichment.descriptions, '')
  ) as search_text,
  items.synced_at
from public.eagle_items items
left join lateral (
  select
    array_agg(distinct tags.tag order by tags.tag) filter (where tags.tag is not null and tags.tag_role = 'safe_auto') as safe_tags,
    array_agg(distinct tags.tag order by tags.tag) filter (where tags.tag is not null and tags.tag_role = 'review') as review_tags,
    array_agg(distinct tags.tag order by tags.tag) filter (where tags.tag is not null) as enriched_tags,
    string_agg(distinct proposals.description, ' ') filter (where proposals.description is not null and proposals.description <> '') as descriptions
  from public.eagle_ai_proposals proposals
  left join public.eagle_ai_proposal_tags tags on tags.proposal_id = proposals.id
  where proposals.eagle_id = items.eagle_id
    and proposals.status in ('approved', 'edited', 'applied')
) enrichment on true
where coalesce(items.is_deleted, false) = false;
`.trim();

export function getMetadataSchemaSql() {
  return METADATA_SCHEMA_SQL;
}
