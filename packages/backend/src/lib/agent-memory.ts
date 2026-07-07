import { query, run } from '../db';
import { chatCompletion } from './llm-router';

export async function ensureMemoryTable(): Promise<void> {
  await run(`
    CREATE TABLE IF NOT EXISTS agent_memory_entries (
      id SERIAL PRIMARY KEY,
      account_id TEXT NOT NULL,
      subject_agent_id TEXT NOT NULL,
      memory_key TEXT NOT NULL,
      content TEXT NOT NULL,
      metadata_json TEXT,
      created_at DOUBLE PRECISION NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_memory_subject ON agent_memory_entries(account_id, subject_agent_id, created_at DESC);
  `);
}

export async function storeMemory(params: {
  accountId: string;
  subjectAgentId: string;
  key: string;
  content: string;
  metadata?: Record<string, unknown>;
}): Promise<{ id: number }> {
  await ensureMemoryTable();
  const rows = await query<{ id: number }>(
    `INSERT INTO agent_memory_entries (account_id, subject_agent_id, memory_key, content, metadata_json, created_at)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
    [
      params.accountId,
      params.subjectAgentId,
      params.key,
      params.content,
      params.metadata ? JSON.stringify(params.metadata) : null,
      Date.now() / 1000,
    ]
  );
  return { id: rows[0]?.id ?? 0 };
}

export async function queryMemory(params: {
  accountId: string;
  subjectAgentId?: string;
  query: string;
  limit?: number;
}): Promise<{ entries: Array<{ key: string; content: string; createdAt: number }>; answer: string; llmUsed: boolean }> {
  await ensureMemoryTable();
  const limit = params.limit ?? 20;

  const rows = params.subjectAgentId
    ? await query<{ memory_key: string; content: string; created_at: number }>(
        `SELECT memory_key, content, created_at FROM agent_memory_entries
         WHERE account_id = $1 AND subject_agent_id = $2
         ORDER BY created_at DESC LIMIT $3`,
        [params.accountId, params.subjectAgentId, limit]
      )
    : await query<{ memory_key: string; content: string; created_at: number }>(
        `SELECT memory_key, content, created_at FROM agent_memory_entries
         WHERE account_id = $1 ORDER BY created_at DESC LIMIT $2`,
        [params.accountId, limit]
      );

  const entries = rows.map((r) => ({
    key: r.memory_key,
    content: r.content,
    createdAt: r.created_at,
  }));

  if (entries.length === 0) {
    return {
      entries: [],
      answer: 'No memory entries yet. Store context first, then ask again.',
      llmUsed: false,
    };
  }

  const corpus = entries
    .map((e, i) => `[${i + 1}] key=${e.key}\n${e.content}`)
    .join('\n\n---\n\n');

  const completion = await chatCompletion({
    messages: [
      {
        role: 'system',
        content: `You are the Collective Memory Agent — retrieve and summarize stored agent context for other agents.
Answer using only the memory corpus. Note gaps clearly. Reply in the user's language.`,
      },
      { role: 'user', content: `Query: ${params.query}\n\nMemory corpus:\n${corpus}` },
    ],
    maxTokens: 900,
  });

  if (!completion?.content) {
    const excerpt = entries
      .slice(0, 5)
      .map((e, i) => `[${i + 1}] **${e.key}**\n${e.content.slice(0, 400)}${e.content.length > 400 ? '…' : ''}`)
      .join('\n\n');
    return {
      entries,
      answer: `Found **${entries.length}** stored entries (raw — AI synthesis unavailable):\n\n${excerpt}\n\n_Set GROQ_API_KEY, XAI_API_KEY, or BAI_API_KEY on morv-api for summarized recall._`,
      llmUsed: false,
    };
  }

  return {
    entries,
    answer: completion.content,
    llmUsed: true,
  };
}
