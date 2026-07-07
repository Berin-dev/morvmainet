import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  filterArgsToSchema,
  buildWebRequestArgs,
  FABRICATED_BASE_MCP_TOOLS,
  isAllowlistedWebRequestUrl,
  pickBaseMcpToolFromLiveList,
} from './base-mcp-client';
import { findBaseMcpToolByRole } from './base-mcp-tool-resolver';
import type { McpToolDef } from './mcp-http-client';
import {
  detectIntentFromRules,
  isNftMintIntent,
  mergeClassifiedIntent,
} from './agent-intent-router';

const LIVE_TOOLS: McpToolDef[] = [
  { name: 'get_wallets', description: 'List wallets' },
  { name: 'send_calls', description: 'Batch contract calls' },
  { name: 'swap', description: 'Swap tokens' },
  { name: 'send', description: 'Send tokens' },
  { name: 'web_request', description: 'HTTP to allowlisted hosts' },
];

const webRequestTool = {
  name: 'web_request',
  description: 'HTTP fetch',
  inputSchema: {
    type: 'object',
    required: ['method', 'url'],
    properties: {
      method: { type: 'string', enum: ['GET', 'POST'] },
      url: { type: 'string' },
      body: { type: 'string' },
    },
  },
} as McpToolDef;

describe('filterArgsToSchema', () => {
  it('defaults HTTP method to POST instead of user prompt text', () => {
    const args = filterArgsToSchema(webRequestTool, {
      message: 'please create nft this image',
      url: 'https://api.opensea.io/api/v2/drops',
    });
    assert.equal(args.method, 'POST');
    assert.equal(args.url, 'https://api.opensea.io/api/v2/drops');
  });

  it('parses JSON body when schema expects object', () => {
    const tool = {
      ...webRequestTool,
      inputSchema: {
        type: 'object',
        required: ['method', 'url', 'body'],
        properties: {
          method: { type: 'string', enum: ['GET', 'POST'] },
          url: { type: 'string' },
          body: { type: 'object' },
        },
      },
    } as McpToolDef;
    const args = buildWebRequestArgs(tool, {
      method: 'POST',
      url: 'https://aggregator-api.kyberswap.com/base/api/v1/route/build',
      body: JSON.stringify({ routeSummary: { id: '1' }, sender: '0xabc' }),
    });
    assert.equal(args.method, 'POST');
    assert.deepEqual((args.body as { routeSummary: { id: string } }).routeSummary.id, '1');
  });
});

describe('isAllowlistedWebRequestUrl', () => {
  const postHosts = [
    'https://aggregator-api.kyberswap.com/base/api/v1/route/build',
    'https://api.opensea.io/api/v2/listings/cross_chain_fulfillment_data',
    'https://mcp.flaunch.gg/v1/upload-image',
    'https://mcp.flaunch.gg/v1/base/launch/prepare',
    'https://api-preview.printr.money/v0/tokens',
    'https://www.clawn.ch/api/prepare/deploy',
    'https://api.o1.exchange/api/v2/order',
    'https://api.venice.ai/api/v1/chat/completions',
    'https://api.bitrefill.com/x402/gift-cards/search',
    'https://mcp.brickken.com/mcp',
    'https://api-v3.balancer.fi/',
    'https://hydrex-agent.com/prepare/add-liquidity',
  ];

  for (const url of postHosts) {
    it(`allows POST host ${new URL(url).hostname}`, () => {
      assert.equal(isAllowlistedWebRequestUrl(url), true);
    });
  }
});

describe('fabricated tools', () => {
  it('lists invoke_plugin as fabricated', () => {
    assert.equal(FABRICATED_BASE_MCP_TOOLS.has('invoke_plugin'), true);
  });
});

describe('findBaseMcpToolByRole', () => {
  it('finds send_calls and swap from live catalog', () => {
    assert.equal(findBaseMcpToolByRole(LIVE_TOOLS, 'send_calls')?.name, 'send_calls');
    assert.equal(findBaseMcpToolByRole(LIVE_TOOLS, 'swap')?.name, 'swap');
  });
});

describe('pickBaseMcpToolFromLiveList', () => {
  it('returns null for NFT intents (plugin flow handles them)', () => {
    const pick = pickBaseMcpToolFromLiveList(LIVE_TOOLS, 'plugin', 'create nft from image');
    assert.equal(pick, null);
  });

  it('picks swap tool for swap intent', () => {
    const pick = pickBaseMcpToolFromLiveList(LIVE_TOOLS, 'onchain_write', 'swap 5 USDC to ETH');
    assert.ok(pick);
    assert.equal(pick!.toolName, 'swap');
  });
});

describe('detectIntentFromRules', () => {
  it('routes create nft with image to opensea plugin flow', () => {
    const hit = detectIntentFromRules(
      'please create nft this image\nImage URL: https://pbs.twimg.com/media/abc.jpg'
    );
    assert.ok(hit);
    if (hit!.intent.kind === 'plugin_pick') {
      assert.equal(hit!.intent.pluginId, 'opensea');
      assert.equal(hit!.intent.category, 'nft');
    }
  });
});

describe('mergeClassifiedIntent', () => {
  it('overrides LLM scrape when user wants NFT browse', () => {
    const merged = mergeClassifiedIntent('check nft termurah di opensea', {
      kind: 'scrape',
      url: 'https://example.com/img.png',
      question: 'nft',
    });
    assert.equal(merged.kind, 'plugin_pick');
    if (merged.kind === 'plugin_pick') {
      assert.equal(merged.pluginId, 'opensea');
    }
  });
});

describe('isNftMintIntent', () => {
  it('matches create nft phrasing', () => {
    assert.equal(isNftMintIntent('please create nft'), true);
  });

  it('does not match fair launch token without nft keyword', () => {
    assert.equal(isNftMintIntent('fair launch my token with this image'), false);
  });
});
