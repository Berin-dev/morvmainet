import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { detectIntentFromRules } from '../agent-intent-router';
import { compactPluginGapForTweet } from '../base-mcp-plugin-input';

describe('bot create nft routing', () => {
  it('clarifies create nft with image instead of plugin_pick', () => {
    const hit = detectIntentFromRules('create nft this', [], 'https://pbs.twimg.com/media/abc.jpg');
    assert.ok(hit);
    assert.equal(hit!.intent.kind, 'clarify');
    assert.equal(hit!.reason, 'plugin_input_gap');
  });

  it('has compact tweet copy for create nft', () => {
    const compact = compactPluginGapForTweet('create nft this', 'opensea');
    assert.ok(compact);
    assert.ok(compact!.length <= 200);
    assert.match(compact!, /mint drop SLUG/i);
  });
});
