import type { ActionOutcomeView } from '@/lib/morv-api';

const CHAT_URL_RE = /https?:\/\/[^\s<>"')\]]+/gi;

export function stripUrlsFromChatReply(text: string): string {
  return text
    .replace(CHAT_URL_RE, '')
    .replace(/\bApprove:\s*/gi, '')
    .replace(/tap the (approval )?link[^\n.]*/gi, '')
    .replace(/please tap the approval link[^\n.]*/gi, '')
    .replace(/open (your )?agent wallet[^\n.]*/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function formatAgentReplyForDisplay(text: string, outcome?: ActionOutcomeView | null): string {
  if (!outcome?.approvalUrl) return text;
  const stripped = stripUrlsFromChatReply(text);
  if (!stripped || stripped.length < 8) {
    return 'I prepared your onchain action. Tap **Approve · Agent Wallet** below to sign in Base Account.';
  }
  return stripped;
}
