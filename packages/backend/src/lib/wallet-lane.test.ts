import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWalletLaneClarifyQuestion,
  isAmbiguousWalletIntent,
  isExplicitAgentWalletIntent,
  parseWalletLaneChoice,
  resolveWalletLaneFollowUp,
  WALLET_LANE_CLARIFY_MARKER,
} from './wallet-lane';
import { detectIntentFromRules } from './agent-intent-router';

describe('wallet-lane', () => {
  it('marks generic wallet balance as ambiguous', () => {
    assert.equal(isAmbiguousWalletIntent('what is my wallet balance'), true);
    assert.equal(isAmbiguousWalletIntent('wallet balance'), true);
    assert.equal(isAmbiguousWalletIntent('balance'), true);
  });

  it('does not mark explicit agent wallet as ambiguous', () => {
    assert.equal(isExplicitAgentWalletIntent('agent wallet balance'), true);
    assert.equal(isAmbiguousWalletIntent('agent wallet balance'), false);
    assert.equal(isAmbiguousWalletIntent('check token on base'), false);
  });

  it('clarify question includes lane marker', () => {
    assert.match(buildWalletLaneClarifyQuestion(), new RegExp(WALLET_LANE_CLARIFY_MARKER.replace(/\*/g, '\\*')));
  });

  it('parses lane choices', () => {
    assert.equal(parseWalletLaneChoice('agent'), 'agent');
    assert.equal(parseWalletLaneChoice('privy'), 'privy');
    assert.equal(parseWalletLaneChoice('b20'), 'b20');
  });

  it('resolves follow-up after clarify', () => {
    const history = [
      { role: 'user' as const, content: 'wallet balance' },
      {
        role: 'assistant' as const,
        content: `Which wallet? ${WALLET_LANE_CLARIFY_MARKER}`,
      },
    ];
    const followUp = resolveWalletLaneFollowUp('agent', history);
    assert.ok(followUp);
    assert.equal(followUp!.lane, 'agent');
    assert.equal(followUp!.prompt, 'wallet balance');
  });
});

describe('detectIntentFromRules wallet lane', () => {
  it('clarifies ambiguous wallet', () => {
    const hit = detectIntentFromRules('my wallet balance');
    assert.ok(hit);
    assert.equal(hit!.reason, 'wallet_lane_ambiguous');
    assert.equal(hit!.intent.kind, 'clarify');
  });

  it('routes follow-up agent to onchain_read', () => {
    const history = [
      { role: 'user' as const, content: 'show wallet balance' },
      { role: 'assistant' as const, content: WALLET_LANE_CLARIFY_MARKER },
    ];
    const hit = detectIntentFromRules('agent', history);
    assert.ok(hit);
    assert.equal(hit!.reason, 'wallet_lane_agent');
    assert.equal(hit!.intent.kind, 'onchain_read');
  });

  it('routes follow-up privy to privy_wallet', () => {
    const history = [
      { role: 'user' as const, content: 'wallet balance' },
      { role: 'assistant' as const, content: WALLET_LANE_CLARIFY_MARKER },
    ];
    const hit = detectIntentFromRules('privy', history);
    assert.ok(hit);
    assert.equal(hit!.intent.kind, 'privy_wallet');
    if (hit!.intent.kind === 'privy_wallet') {
      assert.equal(hit!.intent.action, 'balance');
    }
  });
});
