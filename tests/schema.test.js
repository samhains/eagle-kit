import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import {
  auditMetadataSchemaSql,
  applyMetadataSchema,
  buildSchemaApplyPlan,
  findLatestMetadataMigration,
  postgresEnvFromUrl,
  redactDatabaseUrl,
} from '../lib/schema-apply.js';
import { getMetadataSchemaSql } from '../lib/schema.js';

test('metadata schema includes durable audit and proposal tables with RLS', () => {
  const sql = getMetadataSchemaSql();

  for (const table of [
    'eagle_items',
    'eagle_taxonomies',
    'eagle_metadata_snapshots',
    'eagle_metadata_audits',
    'eagle_metadata_audit_items',
    'eagle_ai_proposal_runs',
    'eagle_ai_proposals',
    'eagle_ai_proposal_tags',
    'eagle_apply_logs',
  ]) {
    assert.match(sql, new RegExp(`create table if not exists public\\.${table}`));
    assert.match(sql, new RegExp(`alter table public\\.${table} enable row level security`));
  }

  assert.match(sql, /confidence >= 0 and confidence <= 1/);
  assert.match(sql, /status in \('pending', 'approved', 'rejected', 'edited', 'applied', 'failed'\)/);
  assert.match(sql, /removed_tags text\[\] not null default/);
  assert.match(sql, /'cleanup_tags'/);
  assert.match(sql, /'skipped_already_present'/);
  assert.match(sql, /create or replace view public\.eagle_item_search/);
  assert.match(sql, /create or replace view public\.eagle_item_facets/);
  assert.match(sql, /with \(security_invoker = true\)/);
  assert.match(sql, /coalesce\(enrichment\.safe_tags, '\{\}'::text\[\]\) as safe_tags/);
  assert.match(sql, /coalesce\(enrichment\.review_tags, '\{\}'::text\[\]\) as review_tags/);
  assert.match(sql, /tags\.tag_role = 'safe_auto'/);
  assert.match(sql, /tags\.tag_role = 'review'/);
});

test('schema safety audit verifies RLS and security-invoker views', () => {
  const safety = auditMetadataSchemaSql();

  assert.equal(safety.ready, true);
  assert.equal(safety.table_count, 9);
  assert.equal(safety.rls_enabled_count, 9);
  assert.deepEqual(safety.missing_rls_tables, []);
  assert.equal(safety.view_count, 2);
  assert.equal(safety.security_invoker_view_count, 2);
  assert.deepEqual(safety.missing_security_invoker_views, []);
  assert.equal(safety.security_definer_count, 0);
});

test('migration artifact matches generated metadata workflow schema', () => {
  const migrationDir = 'supabase/migrations';
  const migration = readdirSync(migrationDir)
    .filter(name => name.endsWith('_eagle_metadata_workflow.sql'))
    .sort()
    .at(-1);

  assert.ok(migration, 'expected a Supabase migration file for the metadata workflow');
  const migrationSql = readFileSync(join(migrationDir, migration), 'utf8').trim();

  assert.equal(migrationSql, getMetadataSchemaSql());
});

test('schema apply plan requires a matching migration and database url', () => {
  const migrationPath = findLatestMetadataMigration();
  const missing = buildSchemaApplyPlan({
    env: {},
    migrationPath,
  });

  assert.equal(missing.can_apply, false);
  assert.deepEqual(missing.ready_reasons, ['missing_SUPABASE_DB_URL']);
  assert.equal(missing.schema_safety.ready, true);

  const ready = buildSchemaApplyPlan({
    env: {
      SUPABASE_DB_URL: 'postgresql://postgres:secret@example.supabase.co:5432/postgres?sslmode=require',
    },
    migrationPath,
  });

  assert.equal(ready.can_apply, true);
  assert.equal(ready.schema_safety.rls_enabled_count, ready.schema_safety.table_count);
  assert.equal(ready.db_url_env, 'SUPABASE_DB_URL');
  assert.equal(ready.db_target, 'postgresql://example.supabase.co:5432/postgres');
});

test('schema apply parses postgres env without exposing the database password', () => {
  const dbUrl = 'postgresql://postgres.ref:p%40ss@aws-0-region.pooler.supabase.com:5432/postgres?sslmode=require';
  const env = postgresEnvFromUrl(dbUrl);

  assert.equal(env.PGHOST, 'aws-0-region.pooler.supabase.com');
  assert.equal(env.PGPORT, '5432');
  assert.equal(env.PGDATABASE, 'postgres');
  assert.equal(env.PGUSER, 'postgres.ref');
  assert.equal(env.PGPASSWORD, 'p@ss');
  assert.equal(env.PGSSLMODE, 'require');
  assert.equal(redactDatabaseUrl(dbUrl), 'postgresql://aws-0-region.pooler.supabase.com:5432/postgres');
});

test('schema apply executes psql with connection details in env, not argv', async () => {
  const migrationPath = findLatestMetadataMigration();
  const calls = [];
  const result = await applyMetadataSchema({
    env: {
      DATABASE_URL: 'postgresql://postgres:secret@example.supabase.co:5432/postgres',
    },
    migrationPath,
    run: async (command, args, options) => {
      calls.push({ command, args, options });
      return { status: 0, stdout: 'CREATE TABLE', stderr: '' };
    },
  });

  assert.equal(result.applied, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].command, 'psql');
  assert.deepEqual(calls[0].args, [
    '-v',
    'ON_ERROR_STOP=1',
    '--no-psqlrc',
    '-f',
    migrationPath,
  ]);
  assert.equal(calls[0].options.env.PGPASSWORD, 'secret');
  assert.equal(calls[0].args.some(arg => String(arg).includes('secret')), false);
});
