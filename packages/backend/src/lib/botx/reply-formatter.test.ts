import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { decodeHtmlEntities, formatTweetReply } from './reply-formatter';

describe('formatTweetReply', () => {
  it('decodes HTML entities in clarify text', () => {
    const text = formatTweetReply({
      reply: 'mint drop &lt;slug&gt; on opensea',
      mentionText: 'create nft this',
      pluginId: 'opensea',
    });
    assert.doesNotMatch(text, /&lt;/);
  });

  it('uses compact create-nft copy for tweets', () => {
    const text = formatTweetReply({
      reply:
        'On Base, NFTs on OpenSea = browse, buy, or mint a drop — not upload-an-image mint.\n\nTry:\n• check nft termurah',
      mentionText: 'create nft this',
      pluginId: 'opensea',
    });
    assert.match(text, /mint drop SLUG/i);
    assert.ok(text.length <= 280);
  });

  it('reserves space for approval link', () => {
    const long = 'x'.repeat(250);
    const text = formatTweetReply({
      reply: long,
      outcome: {
        kind: 'approval',
        approvalUrl: 'https://keys.coinbase.com/approve/abc',
        links: [],
      },
    });
    assert.ok(text.length <= 280);
    assert.match(text, /Approve: https:\/\/keys\.coinbase\.com/);
  });

  it('includes opensea link when outcome has one', () => {
    const text = formatTweetReply({
      reply: 'Mint prepared.',
      outcome: {
        kind: 'nft',
        links: [{ label: 'OpenSea', url: 'https://opensea.io/assets/base/0xabc/1' }],
      },
    });
    assert.match(text, /opensea\.io/);
  });
});

describe('decodeHtmlEntities', () => {
  it('decodes slug placeholders', () => {
    assert.equal(decodeHtmlEntities('mint &lt;slug&gt;'), 'mint <slug>');
  });
});
