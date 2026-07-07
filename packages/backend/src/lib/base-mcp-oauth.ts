import { createHash, randomBytes } from 'crypto';
import {
  BASE_MCP_OAUTH_METADATA_URL,
  BASE_MCP_OAUTH_REGISTER_URL,
  BASE_MCP_SCOPES,
  BASE_MCP_SERVER_URL,
  baseMcpOAuthRedirectUri,
} from './base-mcp-config';

export type OAuthServerMetadata = {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  registration_endpoint?: string;
  code_challenge_methods_supported?: string[];
  scopes_supported?: string[];
};

let cachedMetadata: OAuthServerMetadata | null = null;

export async function fetchOAuthMetadata(): Promise<OAuthServerMetadata> {
  if (cachedMetadata) return cachedMetadata;
  const res = await fetch(BASE_MCP_OAUTH_METADATA_URL, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`Base MCP OAuth metadata ${res.status}`);
  cachedMetadata = (await res.json()) as OAuthServerMetadata;
  return cachedMetadata;
}

export function generatePkce(): { codeVerifier: string; codeChallenge: string } {
  const codeVerifier = randomBytes(32).toString('base64url');
  const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url');
  return { codeVerifier, codeChallenge };
}

export async function registerOAuthClient(redirectUri: string): Promise<string> {
  const envClientId = process.env.BASE_MCP_OAUTH_CLIENT_ID?.trim();
  if (envClientId) return envClientId;

  const res = await fetch(BASE_MCP_OAUTH_REGISTER_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_name: process.env.BASE_MCP_OAUTH_CLIENT_NAME?.trim() || 'Morv Labs',
      redirect_uris: [redirectUri],
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
    }),
    signal: AbortSignal.timeout(20_000),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Base MCP client registration failed: ${text.slice(0, 200)}`);
  }

  const data = (await res.json()) as { client_id?: string };
  if (!data.client_id) throw new Error('Base MCP registration missing client_id');
  return data.client_id;
}

export async function buildAuthorizeUrl(params: {
  clientId: string;
  state: string;
  codeChallenge: string;
}): Promise<string> {
  const meta = await fetchOAuthMetadata();
  const redirectUri = baseMcpOAuthRedirectUri();
  const scope = BASE_MCP_SCOPES.join(' ');
  const url = new URL(meta.authorization_endpoint);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', params.clientId);
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('state', params.state);
  url.searchParams.set('scope', scope);
  url.searchParams.set('code_challenge', params.codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');
  url.searchParams.set('resource', BASE_MCP_SERVER_URL);
  return url.toString();
}

export type TokenResponse = {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  token_type?: string;
};

export async function exchangeAuthorizationCode(params: {
  code: string;
  codeVerifier: string;
  clientId: string;
}): Promise<TokenResponse> {
  const meta = await fetchOAuthMetadata();
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code: params.code,
    redirect_uri: baseMcpOAuthRedirectUri(),
    client_id: params.clientId,
    code_verifier: params.codeVerifier,
    resource: BASE_MCP_SERVER_URL,
  });

  const res = await fetch(meta.token_endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
    signal: AbortSignal.timeout(20_000),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Base MCP token exchange failed: ${text.slice(0, 240)}`);
  }

  return (await res.json()) as TokenResponse;
}

export async function refreshAccessToken(params: {
  refreshToken: string;
  clientId: string;
}): Promise<TokenResponse> {
  const meta = await fetchOAuthMetadata();
  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: params.refreshToken,
    client_id: params.clientId,
    resource: BASE_MCP_SERVER_URL,
  });

  const res = await fetch(meta.token_endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
    signal: AbortSignal.timeout(20_000),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Base MCP token refresh failed: ${text.slice(0, 240)}`);
  }

  return (await res.json()) as TokenResponse;
}
