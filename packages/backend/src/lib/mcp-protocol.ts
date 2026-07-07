/** MCP protocol versions — Jun 2026: RC 2026-07-28 final Jul 2026; Bazaar servers often still on 2025-11-25. */
export const MCP_PROTOCOL_LATEST = '2026-07-28';
export const MCP_PROTOCOL_FALLBACK = '2025-11-25';

export function mcpRequestMeta(protocolVersion: string) {
  return {
    _meta: {
      'io.modelcontextprotocol/protocolVersion': protocolVersion,
      'io.modelcontextprotocol/clientInfo': { name: 'morv-agent', version: '1.0.0' },
      'io.modelcontextprotocol/clientCapabilities': { tools: {} },
    },
  };
}
