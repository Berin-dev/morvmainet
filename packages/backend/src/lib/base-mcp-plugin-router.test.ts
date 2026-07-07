import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { resolveBaseMcpPlugin } from './base-mcp-plugin-router';

describe('resolveBaseMcpPlugin', () => {
  it('routes swap to kyber', () => {
    assert.equal(resolveBaseMcpPlugin('swap 0.01 eth to usdc')?.pluginId, 'kyber');
  });

  it('routes agent wallet swap to kyber', () => {
    assert.equal(resolveBaseMcpPlugin('swap eth to usdc on my agent wallet')?.pluginId, 'kyber');
  });

  it('routes opensea browse to opensea not flaunch', () => {
    assert.equal(resolveBaseMcpPlugin('check ntf murah di opensea')?.pluginId, 'opensea');
  });

  it('routes floor price to opensea', () => {
    assert.equal(resolveBaseMcpPlugin('Show floor price for collection')?.pluginId, 'opensea');
  });

  it('routes gift card to bitrefill', () => {
    assert.equal(resolveBaseMcpPlugin('@base @bitrefill how do I buy a gift card?')?.pluginId, 'bitrefill');
  });

  it('routes fair launch to flaunch', () => {
    assert.equal(resolveBaseMcpPlugin('Fair launch my token')?.pluginId, 'flaunch');
  });

  it('routes fair launch with image to flaunch', () => {
    const route = resolveBaseMcpPlugin('fair launch my token', 'https://x.com/a.jpg');
    assert.equal(route?.pluginId, 'flaunch');
  });

  it('routes create nft to opensea not flaunch', () => {
    const route = resolveBaseMcpPlugin('create nft from this image', 'https://x.com/a.jpg');
    assert.equal(route?.pluginId, 'opensea');
    assert.equal(route?.category, 'nft');
  });

  it('routes cari nft murah to opensea', () => {
    const route = resolveBaseMcpPlugin('cari nft murah di opensea');
    assert.equal(route?.pluginId, 'opensea');
    assert.equal(route?.category, 'nft');
  });

  it('routes venice models to askvenice', () => {
    assert.equal(resolveBaseMcpPlugin('list venice models')?.pluginId, 'askvenice');
  });

  it('routes yield to yield plugin', () => {
    assert.equal(resolveBaseMcpPlugin('Compare yield on USDC')?.pluginId, 'yield');
  });

  it('routes buy nft to opensea not bitrefill', () => {
    assert.equal(resolveBaseMcpPlugin('buy nft on base')?.pluginId, 'opensea');
  });

  it('routes mint token deploy to flaunch not opensea', () => {
    assert.equal(resolveBaseMcpPlugin('fair launch memecoin')?.pluginId, 'flaunch');
  });
});
