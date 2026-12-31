/**
 * IE6 友链与书签收藏路由模块
 */
import type { FastifyInstance } from 'fastify';
import { getDb } from '../db';
import { requireAdmin } from '../middleware/auth';

interface LinkRow {
  id: number;
  title: string;
  url: string;
  description: string;
  category: string;
  sort_order: number;
}

/** 校验并仅允许 http/https 协议链接，防范 javascript: XSS */
function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export async function linkRoutes(app: FastifyInstance): Promise<void> {
  /** GET /api/links — 获取全部友链与书签 */
  app.get('/api/links', async () => {
    const db = getDb();
    const items = db
      .prepare('SELECT * FROM links ORDER BY sort_order ASC, id ASC')
      .all() as LinkRow[];
    return { items };
  });

  /** POST /api/links — 新增友链（仅管理员） */
  app.post('/api/links', { preHandler: requireAdmin }, async (request, reply) => {
    const body = (request.body || {}) as {
      title?: string;
      url?: string;
      description?: string;
      category?: string;
      sort_order?: number;
    };

    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const url = typeof body.url === 'string' ? body.url.trim() : '';
    if (!title || !url) {
      return reply.code(400).send({ error: '链接标题和 URL 不能为空' });
    }
    if (!isSafeHttpUrl(url)) {
      return reply.code(400).send({ error: '链接仅支持 http:// 或 https:// 协议' });
    }

    const description = typeof body.description === 'string' ? body.description.trim() : '';
    const category = typeof body.category === 'string' ? body.category.trim() || '友情链接' : '友情链接';
    const sortOrder = Number.isFinite(Number(body.sort_order)) ? Number(body.sort_order) : 0;

    const db = getDb();
    const result = db
      .prepare('INSERT INTO links (title, url, description, category, sort_order) VALUES (?, ?, ?, ?, ?)')
      .run(title, url, description, category, sortOrder);

    const item = db.prepare('SELECT * FROM links WHERE id = ?').get(result.lastInsertRowid) as LinkRow;
    return reply.code(201).send({ item });
  });

  /** PUT /api/links/:id — 更新友链（仅管理员） */
  app.put('/api/links/:id', { preHandler: requireAdmin }, async (request, reply) => {
    const id = Number((request.params as { id: string }).id);
    if (!Number.isInteger(id) || id <= 0) {
      return reply.code(400).send({ error: '无效的友链 ID' });
    }

    const db = getDb();
    const current = db.prepare('SELECT * FROM links WHERE id = ?').get(id) as LinkRow | undefined;
    if (!current) {
      return reply.code(404).send({ error: '未找到指定友链' });
    }

    const body = (request.body || {}) as Partial<LinkRow>;
    const title = typeof body.title === 'string' ? body.title.trim() || current.title : current.title;
    const url = typeof body.url === 'string' ? body.url.trim() || current.url : current.url;
    if (!isSafeHttpUrl(url)) {
      return reply.code(400).send({ error: '链接仅支持 http:// 或 https:// 协议' });
    }
    const description = typeof body.description === 'string' ? body.description.trim() : current.description;
    const category =
      typeof body.category === 'string' ? body.category.trim() || current.category : current.category;
    const sortOrder =
      body.sort_order !== undefined && Number.isFinite(Number(body.sort_order))
        ? Number(body.sort_order)
        : current.sort_order;

    db.prepare(
      'UPDATE links SET title = ?, url = ?, description = ?, category = ?, sort_order = ? WHERE id = ?'
    ).run(title, url, description, category, sortOrder, id);

    const item = db.prepare('SELECT * FROM links WHERE id = ?').get(id) as LinkRow;
    return { item };
  });

  /** DELETE /api/links/:id — 删除友链（仅管理员） */
  app.delete('/api/links/:id', { preHandler: requireAdmin }, async (request, reply) => {
    const id = Number((request.params as { id: string }).id);
    if (!Number.isInteger(id) || id <= 0) {
      return reply.code(400).send({ error: '无效的友链 ID' });
    }
    const db = getDb();
    db.prepare('DELETE FROM links WHERE id = ?').run(id);
    return { ok: true };
  });
}
