import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  detectPluginMisroute,
  formatPluginRoutingHintsForLlm,
  refineCategoryPlugin,
} from './base-mcp-plugin-catalog';

describe('base-mcp-plugin-catalog', () => {
  it('hints include NOT for guardrails', () => {
    const hints = formatPluginRoutingHintsForLlm();
    assert.match(hints, /flaunch.*NOT for.*NFT/i);
    assert.match(hints, /opensea.*NOT for.*memecoin/i);
    assert.match(hints, /bitrefill.*NOT for.*NFT/i);
  });

  it('blocks flaunch when message mentions nft', () => {
    const msg = detectPluginMisroute('create nft from this image', 'flaunch');
    assert.ok(msg);
    assert.match(msg!, /OpenSea/i);
  });

  it('blocks bitrefill for buy this nft', () => {
    const msg = detectPluginMisroute('buy this nft', 'bitrefill');
    assert.ok(msg);
    assert.match(msg!, /OpenSea/i);
  });

  it('blocks kyber for nft without swap', () => {
    const msg = detectPluginMisroute('check cheapest nft on base', 'kyber');
    assert.ok(msg);
    assert.match(msg!, /OpenSea/i);
  });

  it('refines deploy category to opensea when nft mentioned', () => {
    assert.equal(refineCategoryPlugin('launch nft collection', 'deploy', 'flaunch'), 'opensea');
  });

  it('refines buy category to opensea for nft buy', () => {
    assert.equal(refineCategoryPlugin('buy nft on base', 'buy', 'bitrefill'), 'opensea');
  });
});
