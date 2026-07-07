import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  extractOpenSeaDropSlug,
  resolvePluginFlowKind,
  unwrapMcpWebResponse,
} from './base-mcp-flow-utils';

describe('unwrapMcpWebResponse', () => {
  it('unwraps Base MCP web_request body JSON', () => {
    const out = unwrapMcpWebResponse({
      statusCode: 200,
      headers: {},
      body: JSON.stringify({ api_key: 'test-key', expires_at: '2026-12-01' }),
    });
    assert.equal((out as Record<string, string>).api_key, 'test-key');
  });

  it('throws on HTTP error status in wrapper', () => {
    assert.throws(
      () =>
        unwrapMcpWebResponse({
          statusCode: 502,
          body: 'bad gateway',
        }),
      /WEB_REQUEST_HTTP_502/
    );
  });
});

describe('extractOpenSeaDropSlug', () => {
  it('extracts slug from mint drop phrase', () => {
    assert.equal(extractOpenSeaDropSlug('mint drop cool-cats-base on opensea'), 'cool-cats-base');
  });

  it('extracts slug from opensea URL', () => {
    assert.equal(
      extractOpenSeaDropSlug('https://opensea.io/drops/my-collection'),
      'my-collection'
    );
  });

  it('returns null when no slug', () => {
    assert.equal(extractOpenSeaDropSlug('mint on opensea'), null);
  });
});

describe('resolvePluginFlowKind', () => {
  it('routes fair launch image to flaunch', () => {
    assert.equal(
      resolvePluginFlowKind({
        message: 'fair launch my token on flaunch',
        pluginId: 'flaunch',
        mediaUrl: 'https://x.com/img.jpg',
      }),
      'flaunch_image_launch'
    );
  });

  it('routes create nft image to opensea not flaunch', () => {
    assert.equal(
      resolvePluginFlowKind({
        message: 'create nft from this image',
        pluginId: 'opensea',
        mediaUrl: 'https://x.com/img.jpg',
      }),
      'opensea_list_drops'
    );
  });

  it('routes opensea mint with slug to drop mint', () => {
    assert.equal(
      resolvePluginFlowKind({
        message: 'mint drop cool-cats on opensea',
        pluginId: 'opensea',
      }),
      'opensea_drop_mint'
    );
  });

  it('routes opensea mint without slug to list drops', () => {
    assert.equal(
      resolvePluginFlowKind({
        message: 'opensea mint upcoming drops',
        pluginId: 'opensea',
      }),
      'opensea_list_drops'
    );
  });

  it('routes swap to base_swap', () => {
    assert.equal(
      resolvePluginFlowKind({
        message: 'swap 10 USDC to ETH',
        pluginId: 'kyber',
      }),
      'base_swap'
    );
  });
});
