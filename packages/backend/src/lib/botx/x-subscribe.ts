import crypto from 'node:crypto';
import { getBotConfig } from './config';

function percentEncode(str: string): string {
  return encodeURIComponent(str).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

function queryParamsFromUrl(url: string): { baseUrl: string; params: Record<string, string> } {
  const q = url.indexOf('?');
  if (q === -1) return { baseUrl: url, params: {} };
  const baseUrl = url.slice(0, q);
  const params: Record<string, string> = {};
  for (const part of url.slice(q + 1).split('&')) {
    if (!part) continue;
    const eq = part.indexOf('=');
    const rawKey = eq === -1 ? part : part.slice(0, eq);
    const rawVal = eq === -1 ? '' : part.slice(eq + 1);
    const key = decodeURIComponent(rawKey);
    if (key) params[key] = decodeURIComponent(rawVal);
  }
  return { baseUrl, params };
}

/** OAuth 1.0a — pass full URL (with query string) so signature includes query params. */
export function oauth1AuthHeader(method: string, url: string): Record<string, string> {
  const c = getBotConfig();
  const { baseUrl, params: queryParams } = queryParamsFromUrl(url);
  const oauth: Record<string, string> = {
    oauth_consumer_key: c.apiKey,
    oauth_token: c.accessToken,
    oauth_signature_method: 'HMAC-SHA1',
    oauth_timestamp: String(Math.floor(Date.now() / 1000)),
    oauth_nonce: crypto.randomBytes(16).toString('hex'),
    oauth_version: '1.0',
  };
  const allParams = { ...queryParams, ...oauth };
  const paramString = Object.keys(allParams)
    .sort()
    .map((k) => `${percentEncode(k)}=${percentEncode(allParams[k]!)}`)
    .join('&');
  const baseString = [method.toUpperCase(), percentEncode(baseUrl), percentEncode(paramString)].join('&');
  const signingKey = `${percentEncode(c.apiSecret)}&${percentEncode(c.accessSecret)}`;
  oauth.oauth_signature = crypto.createHmac('sha1', signingKey).update(baseString).digest('base64');
  const header =
    'OAuth ' +
    Object.keys(oauth)
      .sort()
      .map((k) => `${percentEncode(k)}="${percentEncode(oauth[k]!)}"`)
      .join(', ');
  return { Authorization: header };
}

export async function oauth1Fetch(url: string, init: RequestInit = {}): Promise<Response> {
  const method = (init.method ?? 'GET').toUpperCase();
  return fetch(url, {
    ...init,
    method,
    headers: {
      ...oauth1AuthHeader(method, url),
      ...(init.headers as Record<string, string>),
    },
    signal: init.signal ?? AbortSignal.timeout(20_000),
  });
}

/** Subscribe @morvlabs to webhook — required after webhook CRC or events never arrive. */
export async function subscribeBotToWebhook(webhookId: string): Promise<{ ok: boolean; detail: string }> {
  const url = `https://api.twitter.com/2/account_activity/webhooks/${webhookId}/subscriptions/all`;
  const res = await oauth1Fetch(url, { method: 'POST' });
  const text = await res.text();
  if (res.ok || res.status === 204) {
    return { ok: true, detail: 'subscribed' };
  }
  if (res.status === 409 || text.includes('already')) {
    return { ok: true, detail: 'already subscribed' };
  }
  return { ok: false, detail: `${res.status}: ${text.slice(0, 300)}` };
}

export function getWebhookIdFromEnv(): string | null {
  return process.env.X_WEBHOOK_ID?.trim() || null;
}
