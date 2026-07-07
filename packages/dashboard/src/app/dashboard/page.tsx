import { redirect } from 'next/navigation';

/** Legacy path — MCP Hub lives at /mcp */
export default function DashboardRedirectPage() {
  redirect('/mcp');
}
