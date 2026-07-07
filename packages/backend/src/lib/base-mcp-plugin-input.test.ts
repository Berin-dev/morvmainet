import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { detectPluginInputGap } from './base-mcp-plugin-input';

describe('detectPluginInputGap', () => {
  it('asks for image on flaunch without media', () => {
    const q = detectPluginInputGap('Fair launch my token', 'flaunch');
    assert.ok(q);
    assert.match(q!, /image/i);
  });

  it('allows flaunch with image url', () => {
    assert.equal(
      detectPluginInputGap('fair launch', 'flaunch', 'https://x.com/a.png'),
      null
    );
  });

  it('asks swap amount for kyber', () => {
    const q = detectPluginInputGap('swap eth to usdc please', 'kyber');
    assert.ok(q);
    assert.match(q!, /amount/i);
  });

  it('allows swap with sedikit hint', () => {
    assert.equal(detectPluginInputGap('swap dong eth ke usdc', 'kyber'), null);
  });

  it('allows swap with amount', () => {
    assert.equal(detectPluginInputGap('swap 0.01 eth to usdc', 'kyber'), null);
  });

  it('asks collection slug for floor price', () => {
    const q = detectPluginInputGap('Show floor price for collection', 'opensea');
    assert.ok(q);
    assert.match(q!, /slug|collection/i);
  });

  it('allows opensea browse without slug', () => {
    assert.equal(detectPluginInputGap('check nft termurah di opensea', 'opensea'), null);
  });
});
