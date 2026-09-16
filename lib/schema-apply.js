import { spawn } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { getMetadataSchemaSql } from './schema.js';

export function findLatestMetadataMigration(migrationDir = 'supabase/migrations') {
  if (!existsSync(migrationDir)) return '';
  return readdirSync(migrationDir)
    .filter(name => name.endsWith('_eagle_metadata_workflow.sql'))
    .sort()
    .map(name => join(migrationDir, name))
    .at(-1) || '';
}

export function resolveDatabaseUrl(env = process.env, preferredEnv = '') {
  const candidates = preferredEnv
    ? [preferredEnv]
    : ['SUPABASE_DB_URL', 'DATABASE_URL'];
  for (const key of candidates) {
    if (env[key]) return { envName: key, url: env[key] };
  }
  return { envName: candidates[0] || 'SUPABASE_DB_URL', url: '' };
}

export function redactDatabaseUrl(dbUrl = '') {
  if (!dbUrl) return '';
  try {
    const parsed = new URL(dbUrl);
    const database = parsed.pathname ? parsed.pathname.replace(/^\//, '') : '';
    return `${parsed.protocol}//${parsed.hostname}${parsed.port ? `:${parsed.port}` : ''}/${database || ''}`;
  } catch {
    return '<invalid database url>';
  }
}

export function migrationMatchesGeneratedSchema(migrationPath) {
  if (!migrationPath || !existsSync(migrationPath)) return false;
  return readFileSync(migrationPath, 'utf8').trim() === getMetadataSchemaSql();
}

function collectRegex(sql, pattern) {
  return Array.from(sql.matchAll(pattern), match => match[1]).sort();
}

export function auditMetadataSchemaSql(sql = getMetadataSchemaSql()) {
  const tableNames = collectRegex(sql, /create\s+table\s+if\s+not\s+exists\s+public\.([a-z0-9_]+)/gi);
  const rlsTables = collectRegex(sql, /alter\s+table\s+public\.([a-z0-9_]+)\s+enable\s+row\s+level\s+security/gi);
  const viewNames = collectRegex(sql, /create\s+or\s+replace\s+view\s+public\.([a-z0-9_]+)/gi);
  const securityInvokerViews = collectRegex(sql, /create\s+or\s+replace\s+view\s+public\.([a-z0-9_]+)\s+with\s*\(\s*security_invoker\s*=\s*true\s*\)/gi);
  const securityDefinerMatches = sql.match(/\bsecurity\s+definer\b/gi) || [];
  const policyMatches = sql.match(/\bcreate\s+policy\b/gi) || [];

  const rlsSet = new Set(rlsTables);
  const securityInvokerSet = new Set(securityInvokerViews);
  const missingRlsTables = tableNames.filter(table => !rlsSet.has(table));
  const missingSecurityInvokerViews = viewNames.filter(view => !securityInvokerSet.has(view));

  return {
    ready: missingRlsTables.length === 0
      && missingSecurityInvokerViews.length === 0
      && securityDefinerMatches.length === 0,
    table_count: tableNames.length,
    rls_enabled_count: rlsTables.length,
    missing_rls_tables: missingRlsTables,
    view_count: viewNames.length,
    security_invoker_view_count: securityInvokerViews.length,
    missing_security_invoker_views: missingSecurityInvokerViews,
    security_definer_count: securityDefinerMatches.length,
    policy_count: policyMatches.length,
  };
}

export function postgresEnvFromUrl(dbUrl) {
  const parsed = new URL(dbUrl);
  if (!['postgres:', 'postgresql:'].includes(parsed.protocol)) {
    throw new Error('Database URL must start with postgres:// or postgresql://.');
  }
  const env = {
    PGHOST: parsed.hostname,
    PGPORT: parsed.port || '5432',
    PGDATABASE: decodeURIComponent(parsed.pathname.replace(/^\//, '') || 'postgres'),
    PGUSER: decodeURIComponent(parsed.username || ''),
    PGPASSWORD: decodeURIComponent(parsed.password || ''),
  };
  const sslmode = parsed.searchParams.get('sslmode');
  if (sslmode) {
    env.PGSSLMODE = sslmode;
  } else if (parsed.hostname.endsWith('.supabase.co') || parsed.hostname.endsWith('.pooler.supabase.com')) {
    env.PGSSLMODE = 'require';
  }
  return env;
}

export function buildSchemaApplyPlan({
  env = process.env,
  migrationPath = findLatestMetadataMigration(),
  dbUrlEnv = '',
  psqlBin = env.PSQL_BIN || 'psql',
} = {}) {
  const db = resolveDatabaseUrl(env, dbUrlEnv);
  const migrationExists = Boolean(migrationPath && existsSync(migrationPath));
  const migrationMatches = migrationExists && migrationMatchesGeneratedSchema(migrationPath);
  const schemaSafety = auditMetadataSchemaSql(migrationExists ? readFileSync(migrationPath, 'utf8') : getMetadataSchemaSql());
  return {
    migration_path: migrationPath || '',
    migration_exists: migrationExists,
    migration_matches_generated_schema: migrationMatches,
    schema_safety: schemaSafety,
    psql_bin: psqlBin,
    db_url_env: db.envName,
    db_url_configured: Boolean(db.url),
    db_target: redactDatabaseUrl(db.url),
    can_apply: Boolean(migrationExists && migrationMatches && schemaSafety.ready && db.url),
    ready_reasons: [
      !migrationExists ? 'missing_migration' : '',
      migrationExists && !migrationMatches ? 'migration_does_not_match_generated_schema' : '',
      migrationExists && !schemaSafety.ready ? 'schema_safety_check_failed' : '',
      !db.url ? `missing_${db.envName}` : '',
    ].filter(Boolean),
  };
}

export function runCommand(command, args, options = {}) {
  return new Promise((resolve) => {
    const child = spawn(command, args, options);
    let stdout = '';
    let stderr = '';
    child.stdout?.on('data', chunk => { stdout += chunk; });
    child.stderr?.on('data', chunk => { stderr += chunk; });
    child.on('error', error => {
      resolve({ status: 127, stdout, stderr: error.message });
    });
    child.on('close', status => {
      resolve({ status, stdout, stderr });
    });
  });
}

export async function applyMetadataSchema({
  env = process.env,
  migrationPath = findLatestMetadataMigration(),
  dbUrlEnv = '',
  psqlBin = env.PSQL_BIN || 'psql',
  run = runCommand,
} = {}) {
  const db = resolveDatabaseUrl(env, dbUrlEnv);
  const plan = buildSchemaApplyPlan({ env, migrationPath, dbUrlEnv, psqlBin });
  if (!plan.can_apply) {
    throw new Error(`Cannot apply schema: ${plan.ready_reasons.join(', ') || 'unknown reason'}.`);
  }

  const pgEnv = postgresEnvFromUrl(db.url);
  const result = await run(psqlBin, [
    '-v',
    'ON_ERROR_STOP=1',
    '--no-psqlrc',
    '-f',
    migrationPath,
  ], {
    env: {
      ...process.env,
      ...pgEnv,
    },
  });

  return {
    ...plan,
    applied: result.status === 0,
    status: result.status,
    stdout: result.stdout,
    stderr: result.stderr,
  };
}
