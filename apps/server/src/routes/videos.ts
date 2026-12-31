/**
 * 暴风影音片单路由模块
 * 支持维护 Bilibili / YouTube / 外部直链怀旧视频列表。
 */
import type { FastifyInstance } from 'fastify';
import { getDb } from '../db';
import { requireAdmin } from '../middleware/auth';

type VideoSourceType = 'bilibili' | 'youtube' | 'url';

interface VideoRow {
  id: number;
  title: string;
  source_type: VideoSourceType;
  video_url: string;
  description: string;
  sort_order: number;
}

const VALID_SOURCES = new Set<VideoSourceType>(['bilibili', 'youtube', 'url']);

/** 校验视频链接安全性（禁止 javascript: 等伪协议） */
function isSafeVideoUrl(raw: string): boolean {
  const trimmed = raw.trim();
  // 允许用户直接填写纯 BV 号（如 BV1TT4y1f7yt）
  if (/^BV[0-9A-Za-z]{8,14}$/.test(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export async function videoRoutes(app: FastifyInstance): Promise<void> {
  /** GET /api/videos — 获取暴风影音全部片单 */
  app.get('/api/videos', async () => {
    const db = getDb();
    const items = db
      .prepare('SELECT * FROM videos ORDER BY sort_order ASC, id ASC')
      .all() as VideoRow[];
    return { items };
  });

  /** POST /api/videos — 新增视频条目（仅管理员） */
  app.post('/api/videos', { preHandler: requireAdmin }, async (request, reply) => {
    const body = (request.body || {}) as {
      title?: string;
      source_type?: VideoSourceType;
      video_url?: string;
      description?: string;
      sort_order?: number;
    };

    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const videoUrl = typeof body.video_url === 'string' ? body.video_url.trim() : '';
    const sourceType: VideoSourceType =
      body.source_type && VALID_SOURCES.has(body.source_type) ? body.source_type : 'bilibili';

    if (!title || !videoUrl) {
      return reply.code(400).send({ error: '视频标题和链接不能为空' });
    }
    if (!isSafeVideoUrl(videoUrl)) {
      return reply.code(400).send({ error: '仅支持 http(s) 视频链接或有效的 B站 BV 号' });
    }

    const description = typeof body.description === 'string' ? body.description.trim() : '';
    const sortOrder = Number.isFinite(Number(body.sort_order)) ? Number(body.sort_order) : 0;

    const db = getDb();
    const result = db
      .prepare(
        `INSERT INTO videos (title, source_type, video_url, description, sort_order)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(title, sourceType, videoUrl, description, sortOrder);

    const item = db
      .prepare('SELECT * FROM videos WHERE id = ?')
      .get(result.lastInsertRowid) as VideoRow;
    return reply.code(201).send({ item });
  });

  /** PUT /api/videos/:id — 更新视频条目（仅管理员） */
  app.put('/api/videos/:id', { preHandler: requireAdmin }, async (request, reply) => {
    const id = Number((request.params as { id: string }).id);
    if (!Number.isInteger(id) || id <= 0) {
      return reply.code(400).send({ error: '无效的视频 ID' });
    }

    const db = getDb();
    const current = db.prepare('SELECT * FROM videos WHERE id = ?').get(id) as VideoRow | undefined;
    if (!current) {
      return reply.code(404).send({ error: '未找到指定视频' });
    }

    const body = (request.body || {}) as Partial<VideoRow>;
    const title = typeof body.title === 'string' ? body.title.trim() || current.title : current.title;
    const videoUrl =
      typeof body.video_url === 'string' ? body.video_url.trim() || current.video_url : current.video_url;
    if (!isSafeVideoUrl(videoUrl)) {
      return reply.code(400).send({ error: '仅支持 http(s) 视频链接或有效的 B站 BV 号' });
    }
    const sourceType: VideoSourceType =
      body.source_type && VALID_SOURCES.has(body.source_type) ? body.source_type : current.source_type;
    const description =
      typeof body.description === 'string' ? body.description.trim() : current.description;
    const sortOrder =
      body.sort_order !== undefined && Number.isFinite(Number(body.sort_order))
        ? Number(body.sort_order)
        : current.sort_order;

    db.prepare(
      `UPDATE videos
       SET title = ?, source_type = ?, video_url = ?, description = ?, sort_order = ?
       WHERE id = ?`
    ).run(title, sourceType, videoUrl, description, sortOrder, id);

    const item = db.prepare('SELECT * FROM videos WHERE id = ?').get(id) as VideoRow;
    return { item };
  });

  /** DELETE /api/videos/:id — 删除视频条目（仅管理员） */
  app.delete('/api/videos/:id', { preHandler: requireAdmin }, async (request, reply) => {
    const id = Number((request.params as { id: string }).id);
    if (!Number.isInteger(id) || id <= 0) {
      return reply.code(400).send({ error: '无效的视频 ID' });
    }
    const db = getDb();
    db.prepare('DELETE FROM videos WHERE id = ?').run(id);
    return { ok: true };
  });
}
