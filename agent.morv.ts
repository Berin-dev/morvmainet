/**
 * Morv Agent — DCA bot example on Base
 * Run: morv register && morv run "Scan Base and DCA if dip detected"
 *
 * BYOM: set GROQ_API_KEY in .env
 * Wallet: BANKR_API_KEY + BANKR_AGENT_ADDRESS
 */
import { MorvClient } from '@morv-labs/morv';

const morv = new MorvClient({
  apiBaseUrl: 'https://api.morv.run',
  apiKey: process.env.MORV_API_KEY!,
});

const agent = await morv.createAgent({
  id: 'dca-bot',
  model: { provider: 'groq', model: 'llama-3.3-70b-versatile' },
  policy: { dailyLimitUsd: 200, perTxLimitUsd: 50, autoPause: true },
  tools: ['base-x402-discovery', 'base-web-scraper'],
});

const answer = await agent.run(process.argv[2] ?? 'Scan Base pools and DCA if ETH dips 3%');
console.log(answer);
