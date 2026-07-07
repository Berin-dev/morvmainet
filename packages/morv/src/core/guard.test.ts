import { AgentGuard, PolicyViolationError } from '../core/guard';
import { MockWallet as Wallet } from '../integrations/wallets';
import { Policy } from '../core/policy';
import { runAllChecks } from '../checks';
import { SpendTracker } from '../core/tracker';

describe('Policy', () => {
  it('validates limits', () => {
    expect(() => new Policy({ dailyLimitUsd: 0, perTxLimitUsd: 1 })).toThrow();
    expect(() => new Policy({ dailyLimitUsd: 5, perTxLimitUsd: 10 })).toThrow();
  });

  it('merges defaults', () => {
    const p = new Policy({ dailyLimitUsd: 100, perTxLimitUsd: 20 });
    expect(p.config.weeklyLimitUsd).toBe(300);
    expect(p.config.autoPause).toBe(true);
  });
});

describe('SpendTracker', () => {
  let tracker: SpendTracker;

  beforeEach(() => {
    tracker = new SpendTracker(':memory:');
  });

  afterEach(() => {
    tracker.close();
  });

  it('tracks approved spend', () => {
    tracker.record({
      agentId: 'test-agent',
      toAddress: '0xABC',
      amountUsd: 5,
      currency: 'USDC',
      category: 'general',
      memo: 'test',
      timestamp: Date.now() / 1000,
      status: 'approved',
    });
    expect(tracker.spentTodayUsd('test-agent')).toBe(5);
  });

  it('pause state persists', () => {
    tracker.setPaused('test-agent', true, 'limit reached');
    const { paused, reason } = tracker.isPaused('test-agent');
    expect(paused).toBe(true);
    expect(reason).toBe('limit reached');
  });
});

describe('Policy checks', () => {
  let tracker: SpendTracker;
  let policy: Policy;

  beforeEach(() => {
    tracker = new SpendTracker(':memory:');
    policy = new Policy({ dailyLimitUsd: 50, perTxLimitUsd: 10 });
  });

  afterEach(() => {
    tracker.close();
  });

  it('blocks per-tx over limit', () => {
    const result = runAllChecks({
      agentId: 'a1',
      amountUsd: 15,
      toAddress: '0xABC',
      category: 'general',
      policy,
      tracker,
    });
    expect(result.pass).toBe(false);
    expect(result.reason).toContain('Per-transaction limit');
  });

  it('blocks daily limit', () => {
    for (let i = 0; i < 5; i++) {
      tracker.record({
        agentId: 'a1',
        toAddress: '0xABC',
        amountUsd: 10,
        currency: 'USDC',
        category: 'general',
        memo: '',
        timestamp: Date.now() / 1000,
        status: 'approved',
      });
    }
    const result = runAllChecks({
      agentId: 'a1',
      amountUsd: 1,
      toAddress: '0xABC',
      category: 'general',
      policy,
      tracker,
    });
    expect(result.pass).toBe(false);
    expect(result.reason).toContain('Daily limit');
  });

  it('enforces whitelist', () => {
    policy = new Policy({
      dailyLimitUsd: 50,
      perTxLimitUsd: 10,
      whitelist: ['0xallowed'],
    });
    const result = runAllChecks({
      agentId: 'a1',
      amountUsd: 1,
      toAddress: '0xblocked',
      category: 'general',
      policy,
      tracker,
    });
    expect(result.pass).toBe(false);
    expect(result.reason).toContain('whitelist');
  });
});

describe('AgentGuard', () => {
  let guard: AgentGuard;
  let wallet: Wallet;

  beforeEach(() => {
    wallet = new Wallet({ balanceUsd: 100 });
    guard = new AgentGuard({
      agentId: 'test-agent',
      wallet,
      policy: { dailyLimitUsd: 50, perTxLimitUsd: 10 },
      dbPath: ':memory:',
    });
  });

  afterEach(() => {
    guard.destroy();
  });

  it('approves valid payment', async () => {
    const result = await guard.pay({ to: '0xService', amount: 5, currency: 'USDC' });
    expect(result.amountUsd).toBe(5);
    expect(result.txHash).toBeDefined();
    expect(wallet.payments).toHaveLength(1);
  });

  it('rejects over-limit payment', async () => {
    await expect(guard.pay({ to: '0xService', amount: 25, currency: 'USDC' })).rejects.toThrow(
      PolicyViolationError
    );
    expect(wallet.payments).toHaveLength(0);
  });

  it('auto-pauses on violation', async () => {
    await expect(guard.pay({ to: '0xService', amount: 25, currency: 'USDC' })).rejects.toThrow();
    expect(guard.status().isPaused).toBe(true);
  });

  it('resume clears pause', async () => {
    guard.pause('test');
    expect(guard.status().isPaused).toBe(true);
    guard.resume();
    expect(guard.status().isPaused).toBe(false);
  });
});
