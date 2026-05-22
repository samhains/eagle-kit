#!/usr/bin/env node
import { EagleClient } from '../src/eagle-client.js';
import { OpenRouterVisionClient } from '../src/openrouter.js';
import { enrichItems } from '../src/enrich.js';
import { parseArgs, numberFlag } from '../src/args.js';
import { loadDotEnv } from '../src/env.js';

loadDotEnv(new URL('..', import.meta.url).pathname);

const { command, flags } = parseArgs(process.argv.slice(2));
const eagle = new EagleClient();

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

  const available = await eagle.isAvailable();
  if (!available) {
    throw new Error('Eagle API is not reachable at http://localhost:41595. Open Eagle and enable the local API first.');
  }

  const page = selectedOnly
    ? await eagle.getItems({ selected: true, limit })
    : await eagle.queryItems({ query: String(flags.query || flags.q || 'interior'), limit });

  if (page.items.length === 0) {
    console.log('No matching Eagle items found.');
    return;
  }

  console.log(`${apply ? 'Applying' : 'Dry run for'} ${page.items.length} item(s).`);
  const vision = new OpenRouterVisionClient({
    model: flags.model || process.env.OPENROUTER_MODEL,
  });
  const results = await enrichItems({ eagle, vision, items: page.items, apply });
  printResults(results);
  if (!apply) {
    console.log('\nNo Eagle metadata was changed. Re-run with --apply to write these tags and annotations.');
  }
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
    console.log(`- ${result.name}: ${tags}`);
    if (result.description) console.log(`  ${result.description}`);
  }
}

function help(unknownCommand) {
  if (unknownCommand) console.error(`Unknown command: ${unknownCommand}\n`);
  console.log(`eagle-kit

Commands:
  check                         Check the local Eagle API
  skills                        List included agent skills
  search --query interior       Search Eagle full text
  selected                      List currently selected Eagle items
  enrich [options]              Generate AI tags/annotations

Enrich options:
  --query "interior OR room"    Search query, defaults to "interior"
  --selected                    Use currently selected Eagle items
  --limit 25                    Max items, defaults to 20
  --model <openrouter-slug>     Override model
  --apply                       Write metadata to Eagle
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
