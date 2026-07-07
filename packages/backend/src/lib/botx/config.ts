export function isBotxEnabled(): boolean {
  return process.env.MORV_BOTX_ENABLED === 'true';
}

export function getBotxPollMs(): number {
  const n = parseInt(process.env.MORV_BOTX_POLL_MS ?? '90000', 10);
  return Number.isFinite(n) && n >= 30_000 ? n : 90_000;
}

export function getBotConfig() {
  return {
    apiKey: process.env.X_API_KEY?.trim() ?? '',
    apiSecret: process.env.X_API_SECRET?.trim() ?? '',
    accessToken: process.env.X_ACCESS_TOKEN?.trim() ?? '',
    accessSecret: process.env.X_ACCESS_SECRET?.trim() ?? '',
    bearerToken: process.env.X_BEARER_TOKEN?.trim() ?? '',
    botUserId: process.env.X_BOT_USER_ID?.trim() ?? '',
    botHandle: (process.env.X_BOT_HANDLE?.trim() || 'morvlabs').replace(/^@/, '').toLowerCase(),
  };
}

export function isBotConfigured(): boolean {
  const c = getBotConfig();
  return Boolean(c.bearerToken && c.botUserId && c.apiKey && c.apiSecret && c.accessToken && c.accessSecret);
}

export function isWebhookConfigured(): boolean {
  return Boolean(process.env.X_WEBHOOK_ENV?.trim());
}

export function isMentionPollingConfigured(): boolean {
  return isBotConfigured();
}
