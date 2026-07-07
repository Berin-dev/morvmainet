/**
 * Flaunch plugin — image → IPFS → launch prepare → send_calls
 * https://github.com/base/skills/blob/master/skills/base-mcp/plugins/flaunch.md
 */

import {
  callWebRequest,
  deriveTokenName,
  deriveTokenSymbol,
  getAgentWalletAddress,
  imageUrlToDataUrl,
  loadBaseMcpTools,
  parseJsonOutput,
  submitSendCalls,
  type PluginFlowResult,
} from './base-mcp-flow-utils';

export async function runFlaunchImageLaunchFlow(params: {
  accountId: string;
  message: string;
  imageUrl: string;
}): Promise<PluginFlowResult> {
  const steps: string[] = [];
  const tools = await loadBaseMcpTools(params.accountId);

  const creatorAddress = await getAgentWalletAddress(params.accountId, tools);
  steps.push('get_wallets');

  steps.push('fetch_image');
  const base64Image = await imageUrlToDataUrl(params.imageUrl);

  steps.push('flaunch_upload');
  const uploadRaw = await callWebRequest(params.accountId, tools, {
    method: 'POST',
    url: 'https://mcp.flaunch.gg/v1/upload-image',
    body: JSON.stringify({ base64Image }),
  });
  const upload = parseJsonOutput(uploadRaw);
  const ipfsHash =
    (typeof upload?.ipfsHash === 'string' && upload.ipfsHash) ||
    (typeof upload?.tokenURI === 'string' && upload.tokenURI.replace(/^ipfs:\/\//, ''));
  if (!ipfsHash || upload?.success === false) {
    throw new Error('FLAUNCH_IMAGE_UPLOAD_FAILED');
  }

  const symbol = deriveTokenSymbol(params.message);
  const name = deriveTokenName(params.message, symbol);

  steps.push('flaunch_prepare');
  const prepareRaw = await callWebRequest(params.accountId, tools, {
    method: 'POST',
    url: 'https://mcp.flaunch.gg/v1/base/launch/prepare',
    body: JSON.stringify({
      name,
      symbol,
      description: params.message.slice(0, 280),
      imageIpfs: ipfsHash,
      creatorAddress,
    }),
  });
  const prepare = parseJsonOutput(prepareRaw);
  const input = prepare?.input as Record<string, unknown> | undefined;
  if (!input || prepare?.tool !== 'send_calls') {
    throw new Error('FLAUNCH_PREPARE_FAILED');
  }

  steps.push('send_calls');
  const submitted = await submitSendCalls(params.accountId, tools, input);

  return {
    toolName: submitted.toolName,
    output: submitted.output,
    rawText: submitted.rawText,
    approvalUrl: submitted.approvalUrl,
    flow: 'flaunch_image_launch',
    steps,
  };
}
