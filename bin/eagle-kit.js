#!/usr/bin/env node
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EagleClient } from '../src/eagle-client.js';
import { OpenRouterVisionClient } from '../src/openrouter.js';
import { enrichItems } from '../src/enrich.js';
import { parseArgs, numberFlag } from '../src/args.js';
import { loadDotEnv } from '../src/env.js';
import { SupabaseRestClient } from '../src/supabase-client.js';
import { syncEagleToSupabase } from '../src/sync.js';
import { collectEagleItems, eagleItemToAssetRow, eagleLibraryToRow } from '../src/catalog.js';
import { auditSupabaseAssets, writeAuditToSupabase, writeTaxonomyToSupabase } from '../src/metadata-store.js';
import { loadTaxonomy } from '../src/taxonomy.js';

loadDotEnv(new URL('..', import.meta.url).pathname);

const { command, flags } = parseArgs(process.argv.slice(2));
const eagle = new EagleClient();
const repoRoot = dirname(dirname(fileURLToPath(import.meta.url)));

try {
  switch (command) {
    case 'check':
      await check();
      break;
    case 'search':
      await search();
      break;
    case 'selected':
      await selected();
      break;
    case 'skills':
      skills();
      break;
    case 'schema':
      schema();
      break;
    case 'taxonomy':
      await taxonomyCommand();
      break;
    case 'audit':
      await audit();
      break;
    case 'sync':
      await sync();
      break;
    case 'enrich':
      await enrich();
      break;
    default:
      help(command);
      process.exit(command ? 1 : 0);
  }
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

async function check() {
  const available = await eagle.isAvailable();
  if (!available) {
    console.log('Eagle API is not reachable at http://localhost:41595.');
    console.log('Open Eagle, then check Eagle Preferences -> Developer/API settings if needed.');
    process.exit(1);
  }

  const [appInfo, libraryInfo] = await Promise.all([
    eagle.appInfo().catch(() => null),
    eagle.libraryInfo().catch(() => null),
  ]);

  console.log('Eagle API is reachable.');
  if (appInfo?.version) console.log(`App: Eagle ${appInfo.version}`);
  if (libraryInfo?.name) console.log(`Library: ${libraryInfo.name}`);
}

async function search() {
  const query = String(flags.query || flags.q || 'interior');
  const limit = numberFlag(flags, 'limit', 20);
  const page = await eagle.queryItems({ query, limit });
  printItems(page.items, page.total);
}

async function selected() {
  const limit = numberFlag(flags, 'limit', 50);
  const page = await eagle.getItems({ selected: true, limit });
  printItems(page.items, page.total);
}

async function enrich() {
  const limit = numberFlag(flags, 'limit', 20);
  const apply = flags.apply === true;
  const selectedOnly = flags.selected === true;
  const allItems = flags.all === true;
  const writeSupabase = flags.supabase === true || flags.writeSupabase === true;
  const minApplyConfidence = numberFlag(flags, 'minConfidence', allItems ? 0.85 : 0);
  const forceApply = flags.force === true || flags.forceApply === true;

  const available = await eagle.isAvailable();
  if (!available) {
    throw new Error('Eagle API is not reachable at http://localhost:41595. Open Eagle and enable the local API first.');
  }

  const query = String(flags.query || flags.q || 'interior');
  const source = allItems ? 'all' : selectedOnly ? 'selected' : 'query';
  const items = allItems
    ? await collectEagleItems(eagle, { limit, pageSize: numberFlag(flags, 'pageSize', 100) })
    : selectedOnly
      ? (await eagle.getItems({ selected: true, limit })).items
      : (await eagle.queryItems({ query, limit })).items;

  if (items.length === 0) {
    console.log('No matching Eagle items found.');
    return;
  }

  console.log(`${apply ? 'Applying' : 'Dry run for'} ${items.length} item(s).`);
  const vision = new OpenRouterVisionClient({
    model: flags.model || process.env.OPENROUTER_MODEL,
  });
  const runContext = {
    source,
    query: source === 'query' ? query : null,
    model: vision.model,
    applyToEagle: apply,
    applyToSupabase: writeSupabase,
    minApplyConfidence,
    forceApply,
  };
  const supabaseRun = writeSupabase
    ? await startSupabaseRun({ eagle, items, context: runContext })
    : null;
  const results = await enrichItems({
    eagle,
    vision,
    items,
    apply,
    minApplyConfidence,
    forceApply,
    concurrency: numberFlag(flags, 'concurrency', 4),
  });
  printResults(results);
  if (writeSupabase) {
    await finishSupabaseRun({ supabaseRun, eagle, items, results, context: runContext });
  }
  const reportPath = writeReport('enrich', { context: runContext, results });
  console.log(`\nReport: ${reportPath}`);
  if (!apply) {
    console.log('\nNo Eagle metadata was changed. Re-run with --apply to write these tags and annotations.');
  }
}

async function sync() {
  const available = await eagle.isAvailable();
  if (!available) {
    throw new Error('Eagle API is not reachable at http://localhost:41595. Open Eagle and enable the local API first.');
  }

  const supabase = new SupabaseRestClient();
  const result = await syncEagleToSupabase({
    eagle,
    supabase,
    limit: numberFlag(flags, 'limit', 100),
    pageSize: numberFlag(flags, 'pageSize', 100),
    includeThumbnails: flags.withThumbnails === true,
  });
  console.log(`Supabase sync complete: ${result.synced} item(s).`);
}

async function audit() {
  const supabase = new SupabaseRestClient();
  const taxonomy = loadTaxonomy();
  const result = await auditSupabaseAssets(supabase, {
    taxonomy,
    limit: numberFlag(flags, 'limit', 5000),
    pageSize: numberFlag(flags, 'pageSize', 500),
    sampleLimit: numberFlag(flags, 'sample', 25),
  });

  printAudit(result);
  const reportPath = writeReport('audit', result);
  console.log(`\nReport: ${reportPath}`);

  if (flags.supabase === true || flags.writeSupabase === true) {
    await writeTaxonomyToSupabase(supabase, taxonomy);
    const row = await writeAuditToSupabase(supabase, result);
    console.log(`Supabase audit saved${row?.id ? `: ${row.id}` : '.'}`);
  }
}

async function taxonomyCommand() {
  const taxonomy = loadTaxonomy();
  if (flags.supabase === true || flags.writeSupabase === true) {
    const supabase = new SupabaseRestClient();
    await writeTaxonomyToSupabase(supabase, taxonomy);
    console.log(`Published taxonomy ${taxonomy.version} to Supabase.`);
    return;
  }
  console.log(JSON.stringify(taxonomy, null, 2));
}

function schema() {
  const schemaPath = `${repoRoot}/supabase/schema.sql`;
  const compatPath = `${repoRoot}/supabase/ai-sandbox-compat.sql`;
  if (flags.print === true) {
    console.log(readFileSync(schemaPath, 'utf8'));
    if (flags.compat === true) {
      console.log('\n');
      console.log(readFileSync(compatPath, 'utf8'));
    }
    return;
  }
  console.log(`Supabase schema: ${schemaPath}`);
  console.log(`ai-sandbox compatibility SQL: ${compatPath}`);
  console.log('Run it in the Supabase SQL editor before using `eagle-kit sync` or `eagle-kit enrich --supabase`.');
}

function printItems(items, total) {
  console.log(`Found ${items.length}${Number.isFinite(total) ? ` of ${total}` : ''} item(s).`);
  for (const item of items) {
    const tags = (item.tags || []).slice(0, 10).join(', ');
    console.log(`- ${item.name || '(untitled)'} [${item.id}]${tags ? ` tags: ${tags}` : ''}`);
  }
}

function printResults(results) {
  for (const result of results) {
    if (!result.ok) {
      console.log(`- ${result.name}: skipped (${result.error})`);
      continue;
    }
    const tags = result.addedTags.length ? result.addedTags.join(', ') : '(no new tags)';
    const applied = result.applied ? 'applied' : result.skippedApplyReason ? `not applied: ${result.skippedApplyReason}` : 'proposed';
    console.log(`- ${result.name}: ${tags} (${applied})`);
    if (result.description) console.log(`  ${result.description}`);
  }
}

function printAudit(result) {
  const { summary } = result;
  console.log(`Audit: ${summary.total} asset(s), average findability score ${summary.averageScore}/100`);
  console.log('\nIssue counts:');
  for (const [issue, count] of Object.entries(summary.issueCounts)) {
    console.log(`- ${issue}: ${count}`);
  }

  console.log('\nFacet coverage:');
  for (const [facet, count] of Object.entries(summary.facetCounts)) {
    console.log(`- ${facet}: ${count}`);
  }

  if (summary.topUnmatchedTags.length) {
    console.log('\nTop unmatched tags to consider adding/synonymizing:');
    for (const { value, count } of summary.topUnmatchedTags.slice(0, 12)) {
      console.log(`- ${value}: ${count}`);
    }
  }

  if (summary.needsReview.length) {
    console.log('\nLowest-scoring review candidates:');
    for (const item of summary.needsReview.slice(0, 10)) {
      console.log(`- ${item.name || item.eagle_id}: ${item.score}/100 (${item.issues.join(', ')})`);
    }
  }
}

function help(unknownCommand) {
  if (unknownCommand) console.error(`Unknown command: ${unknownCommand}\n`);
  console.log(`eagle-kit

Commands:
  check                         Check the local Eagle API
  skills                        List included agent skills
  schema                        Show the Supabase schema file
  taxonomy                      Print or publish the metadata taxonomy
  audit                         Audit synced Supabase metadata
  sync                          Mirror Eagle item metadata to Supabase
  search --query interior       Search Eagle full text
  selected                      List currently selected Eagle items
  enrich [options]              Generate AI tags/annotations

Enrich options:
  --query "interior OR room"    Search query, defaults to "interior"
  --selected                    Use currently selected Eagle items
  --all                         Walk the library from Eagle item/get
  --limit 25                    Max items, defaults to 20
  --page-size 100               Page size for --all/sync
  --model <openrouter-slug>     Override model
  --concurrency 4               Parallel OpenRouter requests
  --supabase                    Store generated metadata/proposals in Supabase
  --min-confidence 0.85         Gate writes to Eagle unless --force is used
  --apply                       Write metadata to Eagle
  --force                       Apply despite confidence/review flags
`);
}

function skills() {
  console.log(`Included Eagle skills:

- eagle-library
  General interaction with a local Eagle library: check connection, search, inspect selected items, and make cautious metadata updates.
  /Users/owl/Code/eagle-kit/skills/eagle-library/SKILL.md

- eagle-metadata
  Improve Eagle searchability with tags, annotations, and optional OpenRouter vision enrichment.
  /Users/owl/Code/eagle-kit/skills/eagle-metadata/SKILL.md
`);
}

async function startSupabaseRun({ eagle: eagleClient, items, context }) {
  const supabase = new SupabaseRestClient();
  const libraryInfo = await eagleClient.libraryInfo().catch(() => null);
  const libraryRow = eagleLibraryToRow(libraryInfo);
  await supabase.upsert('eagle_libraries', [libraryRow], { onConflict: 'library_id' });
  await supabase.upsert(
    'eagle_assets',
    items.map((item) => eagleItemToAssetRow(item, { libraryId: libraryRow.library_id })),
    { onConflict: 'eagle_id' },
  );

  const runs = await supabase.insert('eagle_enrichment_runs', [{
    run_type: 'metadata',
    model: context.model,
    source: context.source,
    query: context.query,
    apply_to_eagle: context.applyToEagle,
    apply_to_supabase: context.applyToSupabase,
    item_count: items.length,
    options: context,
  }]);

  return { supabase, libraryRow, run: runs?.[0] || null };
}

async function finishSupabaseRun({ supabaseRun, items, results, context }) {
  const { supabase, libraryRow, run } = supabaseRun;
  const itemById = new Map(items.map((item) => [item.id, item]));
  const successful = results.filter((result) => result.ok);
  const errors = results.filter((result) => !result.ok);

  if (successful.length) {
    await supabase.upsert(
      'eagle_assets',
      successful.map((result) => eagleItemToAssetRow(itemById.get(result.id), {
        libraryId: libraryRow.library_id,
        generatedTags: result.proposedTags,
        aiDescription: result.description,
        facets: result.facets,
      })),
      { onConflict: 'eagle_id' },
    );
  }

  await supabase.insert('eagle_metadata_proposals', results.map((result) => ({
    run_id: run?.id || null,
    eagle_id: result.id,
    model: context.model,
    description: result.description || null,
    proposed_tags: result.proposedTags || [],
    facets: result.facets || {},
    confidence: result.confidence,
    review_needed: result.reviewNeeded ?? true,
    applied_to_eagle: Boolean(result.applied),
    applied_to_supabase: Boolean(result.ok),
    error: result.error || null,
    model_response: result.rawAnalysis || {},
  })), { returning: 'minimal' });

  if (run?.id) {
    await supabase.update(`eagle_enrichment_runs`, `id=eq.${encodeURIComponent(run.id)}`, {
      status: 'completed',
      success_count: successful.length,
      error_count: errors.length,
      completed_at: new Date().toISOString(),
    });
  }
}

function writeReport(name, data) {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const path = `${repoRoot}/reports/${name}-${timestamp}.json`;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(data, null, 2)}\n`);
  return path;
}
