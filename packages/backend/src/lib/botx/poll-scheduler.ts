import { fetchRecentMentions } from './x-client';
import { processMentions } from './processor';
import { isBotConfigured, isBotxEnabled } from './config';

let lastSinceId: string | undefined;
let pollTimer: ReturnType<typeof setInterval> | null = null;
let running = false;

export async function pollMentionsOnce(): Promise<{ processed: number; error?: string }> {
  if (!isBotxEnabled() || !isBotConfigured()) {
    return { processed: 0, error: 'botx disabled or not configured' };
  }
  if (running) return { processed: 0 };
  running = true;
  try {
    const mentions = await fetchRecentMentions(lastSinceId);
    if (mentions.length) {
      console.log(`[Morv BotX] poll — ${mentions.length} mention(s) since ${lastSinceId ?? 'start'}`);
      lastSinceId = mentions[0]!.id;
    }
    const ordered = [...mentions].reverse();
    const processed = await processMentions(ordered);
    if (processed) console.log(`[Morv BotX] poll — processed ${processed}`);
    return { processed };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[Morv BotX] poll error:', msg);
    return { processed: 0, error: msg };
  } finally {
    running = false;
  }
}

export function startBotMentionPollScheduler(intervalMs: number): void {
  if (pollTimer) return;
  void pollMentionsOnce();
  pollTimer = setInterval(() => void pollMentionsOnce(), intervalMs);
}

export function getBotPollStatus() {
  return {
    enabled: isBotxEnabled(),
    configured: isBotConfigured(),
    running,
    lastSinceId: lastSinceId ?? null,
  };
}

export function stopBotMentionPollScheduler(): void {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = null;
}
