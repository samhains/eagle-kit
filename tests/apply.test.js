import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

import {
  applyCleanupPlanToEagle,
  applyPlanToEagle,
  planApplyFromCleanupPlan,
  planApplyFromProposalRun,
  verifyCleanupTagsFromLibrary,
  verifyTagsFromLibrary,
} from '../lib/apply.js';

test('plans additive approved tags only', () => {
  const run = {
    proposals: [
      {
        proposal: {
          eagle_id: 'item-1',
          status: 'approved',
          current_tags: ['interior'],
          proposed_tags: ['interior', 'blue', 'render'],
          safe_auto_tags: ['blue', 'render'],
          review_tags: ['cyber reality'],
        },
      },
      {
        proposal: {
          eagle_id: 'item-2',
          status: 'pending',
          current_tags: [],
          proposed_tags: ['character'],
        },
      },
    ],
  };

  const plan = planApplyFromProposalRun(run);

  assert.equal(plan.dry_run, true);
  assert.equal(plan.writes_to_eagle, false);
  assert.equal(plan.writes_to_supabase, false);
  assert.equal(plan.summary.planned_count, 1);
  assert.equal(plan.summary.skipped_count, 1);
  assert.deepEqual(plan.planned[0].applied_tags, ['blue', 'render']);
  assert.deepEqual(plan.planned[0].after_tags, ['interior', 'blue', 'render']);
  assert.equal(plan.skipped[0].eagle_id, 'item-2');
});

test('approved proposals without safe tags are not applied from proposed tags', () => {
  const run = {
    proposals: [
      {
        proposal: {
          eagle_id: 'item-1',
          status: 'approved',
          current_tags: ['interior'],
          proposed_tags: ['interior', 'cyber reality'],
          safe_auto_tags: [],
          review_tags: ['cyber reality'],
        },
      },
    ],
  };

  const plan = planApplyFromProposalRun(run);

  assert.equal(plan.summary.planned_count, 0);
  assert.equal(plan.summary.skipped_count, 1);
  assert.equal(plan.skipped[0].reason, 'no additive tags to apply');
});

test('approved proposals apply only curated safe tags and leave review tags skipped', () => {
  const run = {
    proposals: [
      {
        proposal: {
          eagle_id: 'item-1',
          status: 'approved',
          current_tags: ['interior'],
          proposed_tags: ['interior', 'render', 'cyber reality'],
          safe_auto_tags: ['render'],
          review_tags: ['cyber reality'],
        },
      },
    ],
  };

  const plan = planApplyFromProposalRun(run);

  assert.equal(plan.summary.planned_count, 1);
  assert.deepEqual(plan.planned[0].applied_tags, ['render']);
  assert.deepEqual(plan.planned[0].skipped_tags, ['cyber reality']);
});

test('verifies expected tags from Eagle metadata file fallback', () => {
  const root = mkdtempSync(join(tmpdir(), 'eagle-verify-'));
  const itemDir = join(root, 'images', 'item-1.info');
  mkdirSync(itemDir, { recursive: true });
  writeFileSync(join(itemDir, 'metadata.json'), JSON.stringify({
    id: 'item-1',
    tags: ['interior', 'blue'],
  }));

  const ok = verifyTagsFromLibrary('item-1', ['interior'], { libraryPath: root });
  const missing = verifyTagsFromLibrary('item-1', ['render'], { libraryPath: root });

  assert.equal(ok.ok, true);
  assert.equal(missing.ok, false);
  assert.deepEqual(missing.missing_tags, ['render']);
});

test('apply rejects unexpected 200 responses from non-Web-API endpoints', async () => {
  const plan = {
    dry_run: true,
    planned: [{
      eagle_id: 'item-1',
      after_tags: ['interior', 'render'],
      applied_tags: ['render'],
      skipped_tags: [],
      status: 'approved',
    }],
    summary: { planned_count: 1, skipped_count: 0, additive_tag_count: 1 },
  };

  await assert.rejects(
    applyPlanToEagle(plan, {
      fetchImpl: async () => ({
        ok: true,
        text: async () => JSON.stringify({ appVersion: '4.0.0' }),
      }),
      log: () => {},
    }),
    /Eagle current-tag read failed for item-1/,
  );
});

test('real apply refreshes current Eagle tags before additive update', async () => {
  const calls = [];
  const plan = {
    dry_run: true,
    planned: [{
      eagle_id: 'item-1',
      before_tags: ['interior'],
      after_tags: ['interior', 'render'],
      applied_tags: ['render'],
      skipped_tags: [],
      status: 'approved',
    }],
    summary: { planned_count: 1, skipped_count: 0, additive_tag_count: 1 },
  };

  const result = await applyPlanToEagle(plan, {
    baseUrl: 'http://localhost:41595',
    fetchImpl: async (url, options = {}) => {
      calls.push({ url: String(url), options });
      if (String(url).includes('/api/v2/item/get')) {
        return {
          ok: true,
          text: async () => JSON.stringify({
            status: 'success',
            data: {
              data: [{ id: 'item-1', tags: ['interior', 'human-added'] }],
            },
          }),
        };
      }
      if (String(url).includes('/api/v2/item/update')) {
        return {
          ok: true,
          text: async () => JSON.stringify({ status: 'success', data: { id: 'item-1' } }),
        };
      }
      throw new Error(`unexpected url ${url}`);
    },
    log: () => {},
  });

  const update = calls.find(call => call.url.includes('/api/v2/item/update'));
  assert.deepEqual(JSON.parse(update.options.body).tags, ['interior', 'human-added', 'render']);
  assert.deepEqual(result.applied[0].planned_before_tags, ['interior']);
  assert.deepEqual(result.applied[0].before_tags, ['interior', 'human-added']);
  assert.deepEqual(result.applied[0].after_tags, ['interior', 'human-added', 'render']);
  assert.equal(result.summary.applied_tag_count, 1);
});

test('real apply skips update when planned tags already exist in Eagle', async () => {
  const calls = [];
  const plan = {
    dry_run: true,
    planned: [{
      eagle_id: 'item-1',
      before_tags: ['interior'],
      after_tags: ['interior', 'render'],
      applied_tags: ['render'],
      skipped_tags: [],
      status: 'approved',
    }],
    summary: { planned_count: 1, skipped_count: 0, additive_tag_count: 1 },
  };

  const result = await applyPlanToEagle(plan, {
    fetchImpl: async (url) => {
      calls.push(String(url));
      return {
        ok: true,
        text: async () => JSON.stringify({
          status: 'success',
          data: {
            data: [{ id: 'item-1', tags: ['interior', 'render'] }],
          },
        }),
      };
    },
    log: () => {},
  });

  assert.equal(calls.some(url => url.includes('/api/v2/item/update')), false);
  assert.equal(result.summary.applied_count, 0);
  assert.equal(result.summary.skipped_during_apply_count, 1);
  assert.equal(result.skipped_during_apply[0].action, 'skipped_already_present');
  assert.equal(result.skipped_during_apply[0].planned_action, 'add_tags');
  assert.deepEqual(result.skipped_during_apply[0].after_tags, ['interior', 'render']);
});

test('plans cleanup apply from reviewed cleanup decisions only', () => {
  const plan = planApplyFromCleanupPlan({
    generated_at: 'cleanup-at',
    entries: [
      {
        eagle_id: 'item-1',
        current_tags: ['Videogame', 'Textural', 'Creature/Clothing', 'render'],
        operations: [
          {
            operation_id: 'op-approved',
            decision: 'approve',
            raw_tag: 'Videogame',
            add_tags: ['video game'],
            remove_tags: ['Videogame'],
          },
          {
            operation_id: 'op-edited',
            decision: 'edit',
            raw_tag: 'Textural',
            add_tags: ['material reference'],
            remove_tags: ['Textural'],
          },
          {
            operation_id: 'op-pending',
            decision: 'pending',
            raw_tag: 'Creature/Clothing',
            add_tags: [],
            remove_tags: ['Creature/Clothing'],
          },
        ],
      },
    ],
  });

  assert.equal(plan.dry_run, true);
  assert.equal(plan.writes_to_eagle, false);
  assert.equal(plan.summary.planned_count, 1);
  assert.equal(plan.summary.pending_decision_count, 1);
  assert.equal(plan.summary.approved_operation_count, 1);
  assert.equal(plan.summary.edited_operation_count, 1);
  assert.deepEqual(plan.planned[0].applied_tags, ['video game', 'material reference']);
  assert.deepEqual(plan.planned[0].removed_tags, ['Videogame', 'Textural']);
  assert.deepEqual(plan.planned[0].after_tags, ['Creature/Clothing', 'render', 'video game', 'material reference']);
  assert.deepEqual(plan.planned[0].pending_operation_ids, ['op-pending']);
});

test('cleanup apply refreshes current Eagle tags before removing or adding reviewed tags', async () => {
  const calls = [];
  const plan = {
    dry_run: true,
    planned: [{
      eagle_id: 'item-1',
      action: 'cleanup_tags',
      before_tags: ['Videogame', 'Textural'],
      after_tags: ['video game', 'material reference'],
      applied_tags: ['video game', 'material reference'],
      removed_tags: ['Videogame', 'Textural'],
      skipped_tags: [],
      status: 'reviewed',
    }],
    summary: {
      planned_count: 1,
      skipped_count: 0,
      cleanup_add_tag_count: 2,
      cleanup_remove_tag_count: 2,
      pending_decision_count: 0,
    },
  };

  const result = await applyCleanupPlanToEagle(plan, {
    baseUrl: 'http://localhost:41595',
    fetchImpl: async (url, options = {}) => {
      calls.push({ url: String(url), options });
      if (String(url).includes('/api/v2/item/get')) {
        return {
          ok: true,
          text: async () => JSON.stringify({
            status: 'success',
            data: {
              data: [{ id: 'item-1', tags: ['Videogame', 'Textural', 'human-added'] }],
            },
          }),
        };
      }
      if (String(url).includes('/api/v2/item/update')) {
        return {
          ok: true,
          text: async () => JSON.stringify({ status: 'success', data: { id: 'item-1' } }),
        };
      }
      throw new Error(`unexpected url ${url}`);
    },
    log: () => {},
  });

  const update = calls.find(call => call.url.includes('/api/v2/item/update'));
  assert.deepEqual(JSON.parse(update.options.body).tags, ['human-added', 'video game', 'material reference']);
  assert.deepEqual(result.applied[0].planned_before_tags, ['Videogame', 'Textural']);
  assert.deepEqual(result.applied[0].before_tags, ['Videogame', 'Textural', 'human-added']);
  assert.deepEqual(result.applied[0].after_tags, ['human-added', 'video game', 'material reference']);
  assert.deepEqual(result.applied[0].applied_tags, ['video game', 'material reference']);
  assert.deepEqual(result.applied[0].removed_tags, ['Videogame', 'Textural']);
  assert.equal(result.summary.applied_tag_count, 2);
  assert.equal(result.summary.removed_tag_count, 2);
});

test('cleanup apply skips update when reviewed changes are already reflected in Eagle', async () => {
  const calls = [];
  const plan = {
    dry_run: true,
    planned: [{
      eagle_id: 'item-1',
      action: 'cleanup_tags',
      before_tags: ['Videogame'],
      after_tags: ['video game'],
      applied_tags: ['video game'],
      removed_tags: ['Videogame'],
      skipped_tags: [],
      status: 'reviewed',
    }],
    summary: { planned_count: 1, skipped_count: 0, pending_decision_count: 0 },
  };

  const result = await applyCleanupPlanToEagle(plan, {
    fetchImpl: async (url) => {
      calls.push(String(url));
      return {
        ok: true,
        text: async () => JSON.stringify({
          status: 'success',
          data: {
            data: [{ id: 'item-1', tags: ['video game'] }],
          },
        }),
      };
    },
    log: () => {},
  });

  assert.equal(calls.some(url => url.includes('/api/v2/item/update')), false);
  assert.equal(result.summary.applied_count, 0);
  assert.equal(result.summary.skipped_during_apply_count, 1);
  assert.equal(result.skipped_during_apply[0].planned_action, 'cleanup_tags');
});

test('verifies cleanup additions and removals from Eagle metadata file fallback', () => {
  const root = mkdtempSync(join(tmpdir(), 'eagle-cleanup-verify-'));
  const itemDir = join(root, 'images', 'item-1.info');
  mkdirSync(itemDir, { recursive: true });
  writeFileSync(join(itemDir, 'metadata.json'), JSON.stringify({
    id: 'item-1',
    tags: ['video game', 'human-added'],
  }));

  const ok = verifyCleanupTagsFromLibrary('item-1', {
    expectedPresent: ['video game'],
    expectedAbsent: ['Videogame'],
    libraryPath: root,
  });
  const bad = verifyCleanupTagsFromLibrary('item-1', {
    expectedPresent: ['material reference'],
    expectedAbsent: ['human-added'],
    libraryPath: root,
  });

  assert.equal(ok.ok, true);
  assert.equal(bad.ok, false);
  assert.deepEqual(bad.missing_tags, ['material reference']);
  assert.deepEqual(bad.still_present_tags, ['human-added']);
});
