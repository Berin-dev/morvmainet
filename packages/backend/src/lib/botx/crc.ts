import crypto from 'node:crypto';
import { getBotConfig } from './config';

export function buildCrcResponse(crcToken: string): string {
  const { apiSecret } = getBotConfig();
  if (!apiSecret) throw new Error('X_API_SECRET not configured');
  const hmac = crypto.createHmac('sha256', apiSecret).update(crcToken).digest('base64');
  return `sha256=${hmac}`;
}

export function verifyWebhookSignature(rawBody: string, signatureHeader: string | null): boolean {
  const { apiSecret } = getBotConfig();
  if (!apiSecret || !signatureHeader) return false;
  const expected = crypto.createHmac('sha256', apiSecret).update(rawBody).digest('base64');
  const provided = signatureHeader.replace(/^sha256=/, '');
  try {
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(provided));
  } catch {
    return false;
  }
}
