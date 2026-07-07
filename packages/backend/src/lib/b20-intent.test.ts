import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { detectB20IntentFromRules, parseB20Network, isB20Topic } from './b20-intent';

describe('parseB20Network', () => {
  it('detects sepolia', () => {
    assert.equal(parseB20Network('b20 status on sepolia'), 'sepolia');
  });

  it('detects mainnet', () => {
    assert.equal(parseB20Network('deploy b20 on mainnet'), 'mainnet');
  });
});

describe('detectB20IntentFromRules', () => {
  it('routes b20 status to command', () => {
    const hit = detectB20IntentFromRules('b20 beryl status on sepolia');
    assert.ok(hit);
    assert.equal(hit!.intent.kind, 'b20_command');
    if (hit!.intent.kind === 'b20_command') {
      assert.equal(hit!.intent.commandId, 'status');
      assert.equal(hit!.intent.network, 'sepolia');
      assert.equal(hit!.intent.needsConfirm, false);
    }
  });

  it('asks network for mint write', () => {
    const hit = detectB20IntentFromRules(
      'b20 mint 100 to 0x122716436e038bde7fc5e81273b5e7fd7f24701f on token 0xb200000000000000000000000000000000000001'
    );
    assert.ok(hit);
    assert.equal(hit!.intent.kind, 'clarify');
  });

  it('routes deploy with network', () => {
    const hit = detectB20IntentFromRules('deploy b20 token "Acme" ACM on sepolia');
    assert.ok(hit);
    assert.equal(hit!.intent.kind, 'b20_deploy');
    if (hit!.intent.kind === 'b20_deploy') {
      assert.equal(hit!.intent.symbol, 'ACM');
      assert.equal(hit!.intent.network, 'sepolia');
    }
  });

  it('detects b20 topic from address prefix', () => {
    assert.equal(isB20Topic('inspect 0xb200000000000000000000000000000000000001'), true);
  });
});
