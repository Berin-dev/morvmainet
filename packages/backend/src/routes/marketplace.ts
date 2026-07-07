import { Router, Request, Response } from 'express';
import { query, one, rowToManifest, type DbMcpTool } from '../db';

const router = Router();

function buildMarketplaceFilters(req: Request): { whereSql: string; params: unknown[]; orderSql: string } {
  const { query: q, category, pricing, verified, sortBy } = req.query;

  let whereSql = 'WHERE 1=1';
  const params: unknown[] = [];
  let paramIdx = 1;

  if (q) {
    whereSql += ` AND (id ILIKE $${paramIdx} OR name ILIKE $${paramIdx + 1} OR description ILIKE $${paramIdx + 2} OR tags ILIKE $${paramIdx + 3})`;
    const pattern = `%${q}%`;
    params.push(pattern, pattern, pattern, pattern);
    paramIdx += 4;
  }
  if (category) {
    whereSql += ` AND category = $${paramIdx}`;
    params.push(category);
    paramIdx += 1;
  }
  if (pricing === 'free') whereSql += " AND pricing_type = 'free'";
  if (pricing === 'paid') whereSql += " AND pricing_type != 'free'";
  if (verified === 'true') whereSql += ' AND verified = 1';

  let orderSql: string;
  switch (sortBy) {
    case 'rating':
      orderSql = 'ORDER BY rating DESC';
      break;
    case 'newest':
      orderSql = 'ORDER BY id DESC';
      break;
    case 'price_asc':
      orderSql = 'ORDER BY COALESCE(price_per_request_usd, 0) ASC';
      break;
    default:
      orderSql = 'ORDER BY installs DESC';
  }

  return { whereSql, params, orderSql };
}

router.get('/search', async (req: Request, res: Response) => {
  try {
    const { limit = '20', offset = '0' } = req.query;
    const { whereSql, params, orderSql } = buildMarketplaceFilters(req);

    const countRow = await one<{ total: string }>(
      `SELECT COUNT(*)::text AS total FROM marketplace_tools ${whereSql}`,
      params
    );
    const total = parseInt(countRow?.total ?? '0', 10);

    const limitNum = parseInt(String(limit), 10);
    const offsetNum = parseInt(String(offset), 10);
    const listParams = [...params, limitNum, offsetNum];
    const limitIdx = params.length + 1;
    const offsetIdx = params.length + 2;

    const rows = await query<DbMcpTool>(
      `SELECT * FROM marketplace_tools ${whereSql} ${orderSql} LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
      listParams
    );

    res.json({
      tools: rows.map(rowToManifest),
      total,
      offset: offsetNum,
    });
  } catch (err) {
    console.error('[marketplace/search]', err);
    res.status(500).json({ error: 'Marketplace search failed' });
  }
});

router.get('/tools/:id', async (req: Request, res: Response) => {
  try {
    const row = await one<DbMcpTool>('SELECT * FROM marketplace_tools WHERE id = $1', [req.params.id]);
    if (!row) {
      res.status(404).json({ error: 'Tool not found' });
      return;
    }
    res.json(rowToManifest(row));
  } catch (err) {
    console.error('[marketplace/tools/:id]', err);
    res.status(500).json({ error: 'Failed to load tool' });
  }
});

export default router;
