import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { isBotSelfMention, tweetDirectlyTagsBot } from './mention-filter';
import type { XMention } from './x-client';

const env = process.env;

function mention(overrides: Partial<XMention> & Pick<XMention, 'text'>): XMention {
  const { text, ...rest } = overrides;
  return {
    id: '1',
    authorId: 'user-1',
    mediaUrls: [],
    text,
    ...rest,
  };
}

describe('tweetDirectlyTagsBot', () => {
  beforeEach(() => {
    process.env.X_BOT_USER_ID = 'bot-123';
    process.env.X_BOT_HANDLE = 'morvlabs';
  });
  afterEach(() => {
    process.env = env;
  });

  it('accepts entity mention of bot', () => {
    assert.equal(
      tweetDirectlyTagsBot(
        mention({
          text: 'hey @morvlabs swap eth',
          mentionUserIds: ['bot-123'],
          mentionHandles: ['morvlabs'],
        })
      ),
      true
    );
  });

  it('rejects RT text that only contains @morvlabs in retweet prefix', () => {
    assert.equal(
      tweetDirectlyTagsBot(
        mention({
          text: 'RT @morvlabs: $MORV is now integrated with Base MCP.',
          mentionUserIds: [],
          mentionHandles: [],
        })
      ),
      false
    );
  });

  it('rejects when bot handle not in mention entities', () => {
    assert.equal(
      tweetDirectlyTagsBot(
        mention({
          text: '@base @bitrefill how do I buy a gift card?',
          mentionUserIds: ['111', '222'],
          mentionHandles: ['base', 'bitrefill'],
        })
      ),
      false
    );
  });
});

describe('isBotSelfMention', () => {
  beforeEach(() => {
    process.env.X_BOT_USER_ID = 'bot-123';
  });
  afterEach(() => {
    process.env = env;
  });

  it('detects bot authoring the tweet', () => {
    assert.equal(isBotSelfMention(mention({ text: '@morvlabs hi', authorId: 'bot-123' })), true);
    assert.equal(isBotSelfMention(mention({ text: '@morvlabs hi', authorId: 'user-1' })), false);
  });
});
