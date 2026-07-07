import type { ActionOutcome } from '../action-outcome';
import { sanitizePublicAgentReply } from '../agent-friendly';
import { compactPluginGapForTweet } from '../base-mcp-plugin-input';

const MORV_URL_RE = /https?:\/\/(?:www\.)?morv\.run[^\s]*/gi;
const MORV_KEEP_PATH_RE = /morv\.run\/(profile|b20|agents|login|mcp|status)/i;

export function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function stripMorvUrls(text: string): string {
  return text
    .replace(MORV_URL_RE, (url) => (MORV_KEEP_PATH_RE.test(url) ? url : ''))
    .replace(/\s{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function isUsefulActionLink(url: string): boolean {
  const u = url.toLowerCase();
  if (u.includes('morv.run') || u.includes('morv.labs')) return false;
  return true;
}

/** Only attach URLs for onchain actions — deploy, approve, explorer, OpenSea, etc. */
function shouldAttachOutcomeLinks(outcome: ActionOutcome): boolean {
  if (outcome.approvalUrl) return true;
  if (outcome.kind === 'approval' || outcome.kind === 'token' || outcome.kind === 'nft' || outcome.kind === 'tx') {
    return true;
  }
  return outcome.links.some((l) => isUsefulActionLink(l.url));
}

function buildLinkLines(outcome: ActionOutcome): string[] {
  const lines: string[] = [];
  if (outcome.approvalUrl) {
    lines.push(`Approve: ${outcome.approvalUrl}`);
    return lines;
  }
  for (const link of outcome.links.filter((l) => isUsefulActionLink(l.url)).slice(0, 2)) {
    lines.push(`${link.label}: ${link.url}`);
  }
  return lines;
}

function fitTweetText(main: string, linkLines: string[]): string {
  const links = linkLines.join('\n');
  if (!links) {
    return (main || 'Done.').slice(0, 280);
  }
  const sep = main ? '\n' : '';
  const linkBudget = links.length + sep.length;
  const maxMain = Math.max(60, 280 - linkBudget);
  let body = main;
  if (body.length > maxMain) {
    body = `${body.slice(0, Math.max(0, maxMain - 1)).trimEnd()}…`;
  }
  return `${body}${sep}${links}`.slice(0, 280);
}

export function formatTweetReply(params: {
  reply: string;
  outcome?: ActionOutcome;
  mentionText?: string;
  pluginId?: string;
}): string {
  let main = decodeHtmlEntities(
    stripMorvUrls(sanitizePublicAgentReply(params.reply).replace(/\*\*/g, '').trim())
  );

  const compact =
    params.mentionText && params.pluginId
      ? compactPluginGapForTweet(params.mentionText, params.pluginId)
      : compactPluginGapForTweet(main, 'opensea');
  if (
    compact &&
    (/upload-an-image mint|not upload-an-image/i.test(main) || /\b(create|buat)\b.*\bnft\b/i.test(main))
  ) {
    main = compact;
  }

  const linkLines =
    params.outcome && shouldAttachOutcomeLinks(params.outcome) ? buildLinkLines(params.outcome) : [];

  return fitTweetText(main, linkLines);
}
