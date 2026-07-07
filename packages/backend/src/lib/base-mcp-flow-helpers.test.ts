import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseSwapPair } from './base-mcp-flow-helpers';

describe('parseSwapPair', () => {
  it('parses explicit eth to usdc', () => {
    const p = parseSwapPair('swap 0.05 ETH to USDC on my Agent Wallet');
    assert.ok(p);
    assert.equal(p!.fromSymbol, 'ETH');
    assert.equal(p!.toSymbol, 'USDC');
    assert.equal(p!.amount, '0.05');
  });

  it('parses Indonesian swap without amount as small default', () => {
    const p = parseSwapPair('swap dong eth saya ke usdc sedikit');
    assert.ok(p);
    assert.equal(p!.fromSymbol, 'ETH');
    assert.equal(p!.toSymbol, 'USDC');
    assert.equal(p!.amount, '0.001');
  });

  it('parses usdc to eth without amount', () => {
    const p = parseSwapPair('swap usdc ke eth dong');
    assert.ok(p);
    assert.equal(p!.fromSymbol, 'USDC');
    assert.equal(p!.toSymbol, 'ETH');
    assert.equal(p!.amount, '1');
  });
});
