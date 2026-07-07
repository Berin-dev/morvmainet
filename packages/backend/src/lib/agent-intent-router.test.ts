import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { detectIntentFromRules } from './agent-intent-router';
import { detectPluginInputGap } from './base-mcp-plugin-input';

describe('detectIntentFromRules', () => {
  it('clarifies create nft with image via opensea gap', () => {
    const hit = detectIntentFromRules(
      'please create nft this image\nImage URL: https://pbs.twimg.com/media/abc.jpg'
    );
    assert.ok(hit);
    assert.equal(hit!.intent.kind, 'clarify');
    assert.equal(hit!.reason, 'plugin_input_gap');
  });

  it('routes create nft to opensea', () => {
    const hit = detectIntentFromRules('create nft');
    assert.ok(hit);
    if (hit!.intent.kind === 'plugin_pick') {
      assert.equal(hit!.intent.pluginId, 'opensea');
    }
  });

  it('routes buy this nft to opensea', () => {
    const hit = detectIntentFromRules('buy this nft');
    assert.ok(hit);
    if (hit!.intent.kind === 'plugin_pick') {
      assert.equal(hit!.intent.pluginId, 'opensea');
    }
  });

  it('routes agent wallet balance to onchain_read', () => {
    const hit = detectIntentFromRules('what is my agent wallet balance');
    assert.ok(hit);
    assert.equal(hit!.intent.kind, 'onchain_read');
  });

  it('routes check token on base to onchain_read', () => {
    const hit = detectIntentFromRules('check token on base');
    assert.ok(hit);
    assert.equal(hit!.intent.kind, 'onchain_read');
    assert.equal(hit!.reason, 'agent_wallet_read');
  });

  it('routes opensea mint without slug to list drops', () => {
    const hit = detectIntentFromRules('mint on opensea upcoming drops');
    assert.ok(hit);
    assert.equal(hit!.intent.kind, 'plugin_pick');
    if (hit!.intent.kind === 'plugin_pick') {
      assert.equal(hit!.intent.pluginId, 'opensea');
    }
  });

  it('routes opensea drop slug mint to plugin_pick opensea', () => {
    const hit = detectIntentFromRules('mint drop cool-cats-base on opensea');
    assert.ok(hit);
    assert.equal(hit!.reason, 'opensea_mint');
    if (hit!.intent.kind === 'plugin_pick') {
      assert.equal(hit!.intent.pluginId, 'opensea');
    }
  });

  it('routes swap to plugin_pick trade kyber', () => {
    const hit = detectIntentFromRules('swap 10 USDC to ETH');
    assert.ok(hit);
    assert.equal(hit!.intent.kind, 'plugin_pick');
    if (hit!.intent.kind === 'plugin_pick') {
      assert.equal(hit!.intent.pluginId, 'kyber');
    }
  });

  it('routes agent wallet swap to kyber when amount given', () => {
    const hit = detectIntentFromRules('Swap 0.01 ETH to USDC on my Agent Wallet');
    assert.ok(hit);
    assert.equal(hit!.reason, 'agent_wallet_swap');
    if (hit!.intent.kind === 'plugin_pick') {
      assert.equal(hit!.intent.pluginId, 'kyber');
    }
  });

  it('clarifies agent wallet swap without amount', () => {
    const hit = detectIntentFromRules('Swap ETH to USDC on my Agent Wallet');
    assert.ok(hit);
    assert.equal(hit!.intent.kind, 'clarify');
  });

  it('routes gift card to bitrefill', () => {
    const hit = detectIntentFromRules('How do I buy a gift card with bitrefill?');
    assert.ok(hit);
    if (hit!.intent.kind === 'plugin_pick') {
      assert.equal(hit!.intent.pluginId, 'bitrefill');
    }
  });

  it('routes opensea browse not mint', () => {
    const hit = detectIntentFromRules('check nft termurah di opensea');
    assert.ok(hit);
    if (hit!.intent.kind === 'plugin_pick') {
      assert.equal(hit!.intent.pluginId, 'opensea');
    }
  });

  it('clarifies create nft on opensea', () => {
    const q = detectPluginInputGap('create nft', 'opensea');
    assert.ok(q);
    assert.match(q!, /OpenSea/i);
    assert.match(q!, /flaunch/i);
  });

  it('clarifies flaunch without image instead of running', () => {
    const hit = detectIntentFromRules('Fair launch my token');
    assert.ok(hit);
    assert.equal(hit!.reason, 'plugin_input_gap');
    assert.equal(hit!.intent.kind, 'clarify');
  });

  it('clarifies swap without amount', () => {
    const hit = detectIntentFromRules('swap eth to usdc on agent wallet');
    assert.ok(hit);
    assert.equal(hit!.intent.kind, 'clarify');
  });

  it('clarifies generic wallet balance', () => {
    const hit = detectIntentFromRules('what is my wallet balance');
    assert.ok(hit);
    assert.equal(hit!.reason, 'wallet_lane_ambiguous');
    assert.equal(hit!.intent.kind, 'clarify');
  });
});
